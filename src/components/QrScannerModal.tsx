import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera as CapCamera, CameraResultType, CameraSource } from '@capacitor/camera';
import { haptic } from '../utils/haptics';
import { QrCode, Camera, Upload, X, AlertCircle } from 'lucide-react';

interface QrScannerModalProps {
  onDetected: (rawText: string) => void;
  onClose: () => void;
}

/**
 * Offline QR scanner supporting live camera scanning via getUserMedia + jsQR,
 * plus photo/file fallback via Capacitor Camera or file input.
 */
export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;

    const startLiveScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError('Live camera preview not available. Use Snap / Upload Photo below.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
          scanFrame();
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera access unavailable or denied. Use Snap / Upload Photo below.'
          );
        }
      }
    };

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w > 0 && h > 0) {
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            const imgData = ctx.getImageData(0, 0, w, h);
            const code = jsQR(imgData.data, w, h, {
              inversionAttempts: 'dontInvert',
            });
            if (code && code.data) {
              haptic.success();
              stopCamera();
              onDetected(code.data);
              return;
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(scanFrame);
    };

    startLiveScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [onDetected]);

  const decodeImageDataUrl = (dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, img.width, img.height);
      const code = jsQR(imageData.data, img.width, img.height);
      if (code && code.data) {
        haptic.success();
        stopCamera();
        onDetected(code.data);
      } else {
        haptic.warning();
        setCameraError('No QR code found in that image. Try getting closer or brighter lighting.');
      }
    };
    img.src = dataUrl;
  };

  const handleSnapPhoto = async () => {
    haptic.medium();
    try {
      const photo = await CapCamera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: CameraSource.Camera,
      });
      if (photo.dataUrl) {
        decodeImageDataUrl(photo.dataUrl);
      }
    } catch {
      fileInputRef.current?.click();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        decodeImageDataUrl(ev.target.result as string);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      id="qr-scanner-modal"
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose();
        }
      }}
    >
      <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-3xl border-2 border-zinc-200 overflow-hidden flex flex-col">
        <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-zinc-900">
                Scan QR Label
              </h2>
              <p className="text-[11px] text-zinc-500 font-medium">
                Point at a storage bin or component QR sticker
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-zinc-100 hover:bg-zinc-200 text-zinc-600 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Live Camera Preview */}
          <div className="relative aspect-square w-full rounded-3xl bg-zinc-950 overflow-hidden border border-zinc-200 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Scanning Reticle */}
            {cameraActive && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-48 h-48 border-2 border-white/80 rounded-3xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
            )}

            {!cameraActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-zinc-300 space-y-2">
                <QrCode className="w-10 h-10 text-zinc-400" />
                <p className="text-xs font-semibold">
                  {cameraError || 'Starting camera...'}
                </p>
              </div>
            )}
          </div>

          {cameraError && cameraActive && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs font-semibold text-amber-900">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileUpload}
            className="hidden"
          />

          <div className="grid grid-cols-2 gap-2 pb-safe">
            <button
              type="button"
              onClick={handleSnapPhoto}
              className="py-3 rounded-2xl bg-black hover:bg-zinc-800 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Camera className="w-4 h-4" />
              <span>Snap QR Photo</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="py-3 rounded-2xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span>Upload QR Image</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
