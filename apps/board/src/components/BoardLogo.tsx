interface BoardLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom hand-sketched storyboard rectangle logo mark for Luminis Board,
 * matched to Luminis Prosa's QuillLogo stroke craft and Board's app icon.
 */
export function BoardLogo({ size = 16, className }: BoardLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle translucent storyboard frame interior */}
      <path
        d="M4.6 6.8C9.4 6.5 14.6 6.5 19.4 6.8C19.6 10.3 19.6 13.7 19.3 17.2C14.5 17.5 9.5 17.5 4.7 17.2C4.4 13.7 4.4 10.3 4.6 6.8Z"
        fill="currentColor"
        fillOpacity="0.16"
      />
      {/* Top hand-sketched stroke with asymmetric corner overshoots */}
      <path
        d="M2.6 6.9C8.6 6.3 15.2 6.4 21.3 6.8"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      {/* Bottom hand-sketched stroke */}
      <path
        d="M2.9 17.2C8.9 16.9 15.4 17 21.5 17.3"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      {/* Left hand-sketched vertical stroke with overshoots */}
      <path
        d="M4.7 4.7C4.4 9.5 4.4 14.6 4.7 19.3"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      {/* Right hand-sketched vertical stroke with overshoots */}
      <path
        d="M19.3 4.9C19.6 9.6 19.6 14.7 19.3 19.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}
