import React, { useEffect, useRef } from 'react';

interface TutorialVideoModalProps {
  open: boolean;
  onClose: () => void;
}

export const TutorialVideoModal: React.FC<TutorialVideoModalProps> = ({ open, onClose }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open && videoRef.current) {
      videoRef.current.pause();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-video-title"
      onClick={onClose}
    >
      <div
        className="modal-panel"
        style={{ maxWidth: 960 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2 id="tutorial-video-title">How to Play Rig the Room (55s)</h2>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <a
              href="/videos/how-to-play.mp4"
              download="rig-the-room-how-to-play.mp4"
              className="btn btn-secondary btn-sm"
              style={{ textDecoration: 'none' }}
            >
              Download MP4
            </a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ padding: 18 }}>
          <div className="tutorial-video-frame">
            <video
              ref={videoRef}
              src="/videos/how-to-play.mp4"
              controls
              autoPlay
              playsInline
              preload="metadata"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
