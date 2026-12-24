import React, { useState } from 'react';

interface OveMascotProps {
  mood: 'sleepy' | 'attentive';
  size?: number;
  className?: string;
}

const OVE_MASCOT_SRC = '/assets/aistudio/Gemini_Generated_Image_8a2dd537a432afdb__1__ff09c3d6.jpeg';

/**
 * Ove skarven — StillaLog's calm coastal cormorant mascot under the crescent moon & lantern.
 * Renders the user-provided illustration with a subtle lantern-gold rim when attentive.
 */
export const OveMascot: React.FC<OveMascotProps> = ({ mood, size = 64, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative overflow-hidden rounded-2xl bg-[#141F2D] transition-all duration-200 ${
        mood === 'attentive'
          ? 'ring-2 ring-[#F5C954]/80 shadow-[0_0_20px_rgba(245,201,84,0.2)]'
          : 'ring-1 ring-[#354C64]'
      } ${className}`}
    >
      {!imgFailed ? (
        <img
          src={OVE_MASCOT_SRC}
          alt={mood === 'attentive' ? 'Ove skarven listening calmly' : 'Ove skarven resting by the lantern'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full scale-[1.06] object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label="Ove skarven mascot"
          className="flex h-full w-full items-center justify-center bg-[#1C2A3B] text-xs font-semibold text-[#F5C954]"
        >
          Ove
        </div>
      )}
    </div>
  );
};
