interface QuillLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom literary quill logo mark for Luminis Prosa.
 */
export function QuillLogo({ size = 16, className }: QuillLogoProps) {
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
      {/* Feather body with subtle barb notch */}
      <path
        d="M20.5 3.5C15.5 3.5 11.2 6.1 8.4 10.6L6.6 13.5L9.2 14.3L7.8 16.4L10.4 17.2C14.8 14.8 18.6 10.2 20.5 3.5Z"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Central rachis (quill shaft) extending to nib tip */}
      <path
        d="M20.2 3.8C15.4 8.6 11.2 13.4 4 20.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      {/* Ink nib & breather hole */}
      <path
        d="M4 20.5L6.2 15.6L8.4 17.8L4 20.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
