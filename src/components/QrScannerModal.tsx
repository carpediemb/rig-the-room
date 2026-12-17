import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

interface QrScannerModalProps {
  open: boolean;
  onDetected: (roomCode: string) => void;
  onClose: () => void;
}

/**
 * Extracts a 4-letter Rig the Room code from either a full join URL
 * (e.g. https://rig-the-room.../play?code=ABCD) or a bare 4-letter code.
 */
function extractRoomCode(raw: string): string | null {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    const param = parsed.searchParams.get('code');
    if (param) {
      const clean = param.toUpperCase().replace(/[^A-Z]/g, '');
      if (clean.length === 4) return clean;
    }
  } catch {
    // Not a URL — check raw code pattern
  }
  const direct = trimmed.toUpperCase().replace(/[^A-Z]/g, '');
  if (direct.length === 4) return direct;

  const queryMatch = trimmed.match(/[?&]code=([A-Za-z]{4})/i);
  if (queryMatch) return queryMatch[1].toUpperCase();
  return null;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({ open, onDetected, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('Starting camera...');

  useEffect(() => {
    if (!open) return;
    let active = true;
    let stream: MediaStream | null = null;
    let rafId: number | null = null;

    const stopAll = () => {
      active = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
    };

    const startScanner = async () => {
      setCameraError(null);
      setStatusText('Point your camera at the QR code on the TV screen.');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser. Point your device’s built-in Camera app at the TV QR code or type the 4-letter code manually.'
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.setAttribute('playsinline', 'true');
        await video.play();

        // Use native BarcodeDetector when available (Chrome Android / Galaxy Tab), with jsQR fallback (Safari iOS/iPad)
        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => {
              detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
            };
          }
        ).BarcodeDetector;
        const nativeDetector = BarcodeDetectorCtor
          ? new BarcodeDetectorCtor({ formats: ['qr_code'] })
          : null;

        let lastScanTime = 0;

        const scanFrame = async (timestamp: number) => {
          if (!active) return;
          if (timestamp - lastScanTime >= 160 && video.readyState >= 2) {
            lastScanTime = timestamp;
            try {
              let foundRaw: string | null = null;

              if (nativeDetector) {
                const hits = await nativeDetector.detect(video);
                if (hits.length > 0 && hits[0].rawValue) {
                  foundRaw = hits[0].rawValue;
                }
              }

              if (!foundRaw && canvasRef.current && video.videoWidth > 0 && video.videoHeight > 0) {
                const canvas = canvasRef.current;
                const targetW = Math.min(480, video.videoWidth);
                const scale = targetW / video.videoWidth;
                const targetH = Math.round(video.videoHeight * scale);
                if (canvas.width !== targetW || canvas.height !== targetH) {
                  canvas.width = targetW;
                  canvas.height = targetH;
                }
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(video, 0, 0, targetW, targetH);
                  const imageData = ctx.getImageData(0, 0, targetW, targetH);
                  const decoded = jsQR(imageData.data, targetW, targetH, {
                    inversionAttempts: 'dontInvert',
                  });
                  if (decoded?.data) {
                    foundRaw = decoded.data;
                  }
                }
              }

              if (foundRaw) {
                const code = extractRoomCode(foundRaw);
                if (code) {
                  stopAll();
                  onDetected(code);
                  return;
                } else {
                  setStatusText('QR detected, but it isn’t a Rig the Room code—keep aiming at the TV.');
                }
              }
            } catch {
              // ignore transient frame decode errors
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };

        rafId = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (!active) return;
        const denied =
          err instanceof DOMException &&
          (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
        setCameraError(
          denied
            ? 'Camera permission was blocked. Allow camera access in your browser settings, use your built-in Camera app, or enter the 4-letter code manually.'
            : 'Could not start the camera on this device. You can still scan with your device’s Camera app or type the 4-letter room code.'
        );
      }
    };

    startScanner();

    return () => {
      stopAll();
    };
  }, [open, onDetected]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scan-title"
      onClick={onClose}
    >
      <div className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="qr-scan-title">Scan Room QR Code</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
        </div>

        <div className="modal-body" style={{ alignItems: 'center', textAlign: 'center' }}>
          {cameraError ? (
            <div className="landing-error" style={{ width: '100%', textAlign: 'left' }}>
              {cameraError}
            </div>
          ) : (
            <>
              <div className="qr-camera-viewport">
                <video ref={videoRef} muted playsInline autoPlay />
                <div className="qr-camera-reticle" aria-hidden="true" />
              </div>
              <canvas ref={canvasRef} style={{ display: 'none' }} />
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>{statusText}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
