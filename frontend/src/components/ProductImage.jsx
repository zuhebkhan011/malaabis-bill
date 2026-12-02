import { useEffect, useState } from "react";
import { getProductImageUrl, getFallbackImage } from "../utils/imageUrl";
import { authFetch } from "../services/authService";

/**
 * ProductImage — renders a product image with authenticated loading for protected
 * /uploads/ paths and graceful error fallback.
 */
export default function ProductImage({
  src,
  alt = "",
  className = "",
  style = {},
  productName = "",
}) {
  const primaryUrl = getProductImageUrl(src);
  const fallbackUrl = getFallbackImage(productName || alt);
  const isProtectedUpload =
    Boolean(src) &&
    (String(src).trim().startsWith("/uploads/") || primaryUrl.includes("/uploads/"));

  const [blobSrc, setBlobSrc] = useState(null);
  const [failedUrl, setFailedUrl] = useState(null);

  useEffect(() => {
    if (!isProtectedUpload) {
      return undefined;
    }

    let active = true;
    let objectUrl = null;

    (async () => {
      try {
        const res = await authFetch(primaryUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        if (active) {
          setBlobSrc(objectUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
        }
      } catch {
        if (active) {
          setFailedUrl(primaryUrl);
        }
      }
    })();

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isProtectedUpload, primaryUrl]);

  const currentSrc =
    failedUrl === primaryUrl
      ? fallbackUrl
      : isProtectedUpload
      ? blobSrc || fallbackUrl
      : primaryUrl;

  return (
    <img
      src={currentSrc}
      alt={alt}
      className={className}
      style={style}
      onError={() => setFailedUrl(primaryUrl)}
      loading="lazy"
    />
  );
}
