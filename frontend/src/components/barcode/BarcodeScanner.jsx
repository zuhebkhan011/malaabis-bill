import React, { useEffect, useMemo, useRef, useState } from "react";
import Quagga from "@ericblade/quagga2";

function normalizeBarcode(value) {
  const str = String(value || "").trim();
  if (str.startsWith("{") && str.endsWith("}")) {
    try {
      const parsed = JSON.parse(str);
      return String(parsed.invoiceNo || parsed.invoiceNumber || parsed.id || parsed.sku || str).trim().toUpperCase();
    } catch (_) {}
  }
  return str.toUpperCase().replace(/\s+/g, "");
}

export default function BarcodeScanner({ open, onClose, onDetected }) {
  const scannerRef = useRef(null);
  const onDetectedRef = useRef(onDetected);
  const lastScanRef = useRef({ code: "", at: 0 });
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Preparing camera...");
  const [manualCode, setManualCode] = useState("");

  const supportsCamera = useMemo(
    () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia,
    []
  );

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    let mounted = true;
    let hasStarted = false;
    let barcodeDetectorInterval = null;

    const handleDetected = (result) => {
      const code = normalizeBarcode(result?.codeResult?.code);
      if (!code) {
        return;
      }

      const now = Date.now();
      const lastScan = lastScanRef.current;
      if (lastScan.code === code && now - lastScan.at < 1400) {
        return;
      }

      lastScanRef.current = { code, at: now };
      setStatus(`Scanned ${code}`);
      onDetectedRef.current?.(code, result);

      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate(40);
      }
    };

    if (!supportsCamera) {
      setError("Camera access is unavailable on this device or browser.");
      setStatus("Manual entry only");
      return undefined;
    }

    const targetElement = scannerRef.current;
    if (!targetElement) {
      return undefined;
    }

    setError("");
    setStatus("Starting camera...");

    try {
      Quagga.init(
        {
          inputStream: {
            type: "LiveStream",
            target: targetElement,
            constraints: {
              facingMode: "environment",
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            area: {
              top: "14%",
              right: "10%",
              left: "10%",
              bottom: "18%",
            },
          },
          locator: {
            patchSize: "medium",
            halfSample: true,
          },
          numOfWorkers: Math.max(
            1,
            Math.min(2, typeof navigator !== "undefined" && navigator.hardwareConcurrency ? navigator.hardwareConcurrency - 1 : 1)
          ),
          frequency: 10,
          locate: true,
          decoder: {
            readers: [
              "code_128_reader",
              "ean_reader",
              "ean_8_reader",
              "upc_reader",
              "upc_e_reader",
              "code_39_reader",
            ],
          },
        },
        (initError) => {
          if (!mounted) {
            try {
              Quagga.stop();
            } catch (_) {}
            return;
          }

          if (initError) {
            const errName = initError.name || "";
            let msg = initError.message || "Unable to start the scanner.";
            if (errName === "NotAllowedError" || msg.includes("Permission denied") || msg.includes("denied")) {
              msg = "Camera permission was denied. Please allow camera access in browser settings or use manual code entry.";
            } else if (errName === "NotFoundError" || msg.includes("NotFound")) {
              msg = "No compatible camera was detected on this device.";
            } else if (errName === "NotReadableError") {
              msg = "Camera is currently locked or in use by another application.";
            }
            setError(msg);
            setStatus("Manual entry available");
            return;
          }

          try {
            Quagga.onDetected(handleDetected);
            Quagga.start();
            hasStarted = true;
            setStatus("Scanner ready");
          } catch (e) {
            setError("Scanner could not start: " + (e.message || "Unknown error"));
            setStatus("Manual entry available");
            return;
          }

          // Ensure iOS WKWebView plays video inline & muted without forcing fullscreen
          const videoEl = targetElement.querySelector("video");
          if (videoEl) {
            videoEl.muted = true;
            videoEl.setAttribute("muted", "true");
            videoEl.setAttribute("autoplay", "true");
            videoEl.setAttribute("playsinline", "true");
            videoEl.setAttribute("webkit-playsinline", "true");
            videoEl.play().catch(() => {});
          }

          // Native BarcodeDetector acceleration for QR Codes (e.g. Invoice QR) and 2D/1D codes
          if (typeof window !== "undefined" && "BarcodeDetector" in window) {
            try {
              const detector = new window.BarcodeDetector({
                formats: ["qr_code", "code_128", "code_39", "ean_13", "ean_8", "upc_a", "upc_e"],
              });

              barcodeDetectorInterval = setInterval(async () => {
                if (!mounted) return;
                const video = targetElement.querySelector("video");
                if (video && video.readyState >= 2) {
                  try {
                    const detectedCodes = await detector.detect(video);
                    if (detectedCodes && detectedCodes.length > 0) {
                      const rawVal = detectedCodes[0].rawValue;
                      if (rawVal) {
                        handleDetected({ codeResult: { code: rawVal } });
                      }
                    }
                  } catch (_) {}
                }
              }, 250);
            } catch (_) {}
          }
        }
      );
    } catch (err) {
      if (mounted) {
        setError("Camera initialization error: " + (err.message || "Failed to initialize"));
        setStatus("Manual entry available");
      }
    }

    return () => {
      mounted = false;
      if (barcodeDetectorInterval) {
        clearInterval(barcodeDetectorInterval);
      }
      if (hasStarted) {
        try {
          Quagga.offDetected(handleDetected);
        } catch (_error) {
          // Ignore
        }

        try {
          Quagga.stop();
        } catch (_error) {
          // Ignore
        }
      }

      // Explicitly stop any active media stream tracks on scanner element to release camera lock
      try {
        const video = targetElement.querySelector("video");
        if (video && video.srcObject) {
          const stream = video.srcObject;
          if (stream.getTracks) {
            stream.getTracks().forEach((track) => track.stop());
          }
          video.srcObject = null;
        }
      } catch (_) {}
    };
  }, [open, supportsCamera]);

  const submitManualCode = () => {
    const code = normalizeBarcode(manualCode);
    if (!code) {
      return;
    }

    onDetected?.(code);
    setManualCode("");
  };

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[80] bg-black text-white flex flex-col">
      <div className="flex items-center justify-between px-4 py-4 border-b border-white/10 bg-black/80 backdrop-blur-md">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-secondary">Barcode Scanner</p>
          <h2 className="text-lg font-semibold text-white mt-1">Fullscreen camera scan</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-colors"
          aria-label="Close scanner"
        >
          <span className="material-symbols-outlined">close</span>
        </button>
      </div>

      <div className="flex-1 relative overflow-hidden bg-black">
        <div ref={scannerRef} className="scanner-camera h-full w-full" />

        <div className="scanner-overlay absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/15 to-black/80" />
          <div className="absolute inset-x-0 top-24 flex justify-center">
            <div className="w-[82vw] max-w-[360px] aspect-[3/4] border border-primary/80 rounded-[28px] shadow-[0_0_0_999px_rgba(0,0,0,0.35)] relative overflow-hidden">
              <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent,rgba(242,202,80,0.08),transparent)] animate-scan-line" />
              <div className="absolute inset-x-6 top-6 flex justify-between text-[10px] uppercase tracking-[0.24em] text-white/80">
                <span>Align barcode</span>
                <span>{status}</span>
              </div>
              <div className="absolute inset-x-8 top-1/2 h-px bg-primary shadow-[0_0_18px_rgba(242,202,80,0.9)] animate-scan-line" />
            </div>
          </div>
        </div>

        <div className="absolute left-0 right-0 bottom-0 p-4 pb-safe bg-gradient-to-t from-black via-black/95 to-black/70 border-t border-white/10">
          <div className="max-w-xl mx-auto space-y-3">
            <p className="text-sm text-secondary text-center">
              {error || "Point the camera at a product barcode. The cart will update automatically after a scan."}
            </p>

            <div className="flex gap-2">
              <input
                className="flex-1 min-h-[48px] rounded-xl bg-white/8 border border-white/15 px-4 text-white placeholder:text-white/45 focus:outline-none focus:border-primary"
                placeholder="Manual barcode entry"
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    submitManualCode();
                  }
                }}
              />
              <button
                type="button"
                onClick={submitManualCode}
                className="min-w-[96px] px-4 rounded-xl bg-primary text-black font-semibold uppercase tracking-wider"
              >
                Add
              </button>
            </div>

            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.24em] text-white/55">
              <span>{supportsCamera ? "Camera ready" : "Camera not supported on this device"}</span>
              <span>Fast scan mode</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}