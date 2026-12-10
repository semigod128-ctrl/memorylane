import { useState } from 'react';
import { Camera } from 'lucide-react';

interface SafePhotoProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function SafePhoto({ src, alt, className = '', fallbackTitle }: SafePhotoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F0ECE4] via-[#E8E2EE] to-[#ECE7DF] dark:from-[#1B1B22] dark:via-[#231F30] dark:to-[#18181F] text-[#57534E] dark:text-[#A9A4B3] p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Camera className="w-6 h-6 text-[#6B5B8E] dark:text-[#C5B8E6] mb-2 opacity-75" strokeWidth={1.5} />
        <span className="font-serif text-sm text-[#111114] dark:text-[#F5F3EE] line-clamp-2">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
