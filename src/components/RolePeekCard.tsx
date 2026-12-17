import React, { useState } from 'react';
import type { PlayerRoleSecret } from '@shared/types';

interface RolePeekCardProps {
  secret: PlayerRoleSecret;
  defaultCollapsed?: boolean;
  compact?: boolean;
}

/**
 * Identical screen silhouette and neutral dark charcoal surface across BOTH
 * CROWD and RIGGER so nobody across the room can read your role from color.
 * Supports both Hold-to-Peek and Tap-to-Toggle privacy controls.
 */
export const RolePeekCard: React.FC<RolePeekCardProps> = ({
  secret,
  defaultCollapsed = true,
  compact = false,
}) => {
  const [holding, setHolding] = useState(false);
  const [toggledOpen, setToggledOpen] = useState(!defaultCollapsed);

  const visible = holding || toggledOpen;

  return (
    <div
      className="role-shield-card"
      style={compact ? { minHeight: 'auto', padding: '16px' } : undefined}
    >
      {!visible ? (
        <div
          className="role-shield-cover"
          onPointerDown={() => setHolding(true)}
          onPointerUp={() => setHolding(false)}
          onPointerLeave={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
        >
          <div className="role-shield-icon" aria-hidden="true">
            ◎
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.15rem' }}>Private Role Card</div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', maxWidth: '28ch' }}>
            Shield your phone, then hold below or tap Reveal to view your secret assignment.
          </p>
        </div>
      ) : (
        <div className="role-secret-body">
          <div className="role-badge-text">YOUR SECRET ASSIGNMENT</div>
          <div className="role-title-text">
            {secret.role === 'RIGGER' ? 'RIGGER' : 'THE CROWD'}
          </div>

          <div className="role-mission-box">
            <div
              className="mono"
              style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 4 }}
            >
              {secret.role === 'RIGGER' ? 'SECRET HEIST MISSION' : 'YOUR OBJECTIVE'}
            </div>
            <strong>{secret.missionSummary}</strong>
          </div>

          {secret.role === 'RIGGER' && (
            <div>
              <div
                className="mono"
                style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: 6 }}
              >
                {secret.partners.length > 0 ? 'YOUR SECRET PARTNERS' : 'SOLO RIGGER'}
              </div>
              {secret.partners.length > 0 ? (
                <div className="role-partners-list">
                  {secret.partners.map((partner) => (
                    <span key={partner.id} className="role-partner-chip">
                      <span className="badge-symbol">{partner.badgeIcon}</span> {partner.displayName}
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  You are the lone Rigger this round—blend in and steer the room!
                </div>
              )}
              <p style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginTop: 8 }}>
                Bust threshold: {secret.bustThreshold} Crowd votes. Stay under {secret.bustThreshold} to
                earn your +100 Escape bonus!
              </p>
            </div>
          )}

          {secret.role === 'CROWD' && (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.45 }}>
              Watch out for players pushing the room away from the honest Step 1 average. Accusing any
              Rigger earns +150 Detective points!
            </p>
          )}
        </div>
      )}

      <div className="role-shield-controls">
        <button
          type="button"
          className="btn btn-secondary"
          onPointerDown={() => setHolding(true)}
          onPointerUp={() => setHolding(false)}
          onPointerLeave={() => setHolding(false)}
          onPointerCancel={() => setHolding(false)}
        >
          {holding ? 'Peeking...' : 'Hold to Peek'}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => setToggledOpen((prev) => !prev)}
        >
          {toggledOpen ? 'Hide' : 'Tap Toggle'}
        </button>
      </div>
    </div>
  );
};
