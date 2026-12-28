type BrandLogoProps = {
  size?: number;
  className?: string;
};

export function BrandLogo({ size = 28, className }: BrandLogoProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width={size} height={size} className={className} role="img" aria-label="Career Chronicles">
      {size < 32 ? (
        <>
          <path d="M77 23A38 38 0 1 0 77 77" fill="none" stroke="#FFFFFF" strokeWidth="13" strokeLinecap="round" />
          <path d="M62 38A17 17 0 1 0 62 62" fill="none" stroke="#22C55E" strokeWidth="13" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M78.3 21.7A40 40 0 1 0 78.3 78.3" fill="none" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
          <path d="M65.5 34.5A22 22 0 1 0 65.5 65.5" fill="none" stroke="#22C55E" strokeWidth="9" strokeLinecap="round" />
          <circle cx="50" cy="50" r="7" fill="#FFFFFF" />
        </>
      )}
    </svg>
  );
}
