import React, { useState } from 'react';

export const TENICA_LOGO_SRC = '/assets/aistudio/TENICA_Logo_a38734cf.png';

interface TenicaLogoProps {
  className?: string;
}

export const TenicaLogo: React.FC<TenicaLogoProps> = ({ className = 'h-8 w-auto' }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="inline-flex flex-col leading-none select-none">
        <span className="font-display font-bold tracking-wider text-slate-950 text-base">
          TENICA
        </span>
        <span className="text-[9px] font-medium tracking-widest text-slate-500 mt-0.5">
          GLOBAL SOLUTIONS
        </span>
      </span>
    );
  }

  return (
    <img
      src={TENICA_LOGO_SRC}
      alt="TENICA Global Solutions"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-contain select-none ${className}`}
    />
  );
};
