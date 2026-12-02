/**
 * Isolated Print Service for Malaabis Studio A4 Barcode Sheets.
 * Uses a sandboxed hidden iframe with independent CSS to guarantee:
 * - Exact 210mm x 297mm A4 page sizing with zero browser margin interference
 * - Removal of browser headers and footers (date, title, URL) via @page margin: 0
 * - Complete isolation from the app's dark theme, modal transforms, and backdrop filters
 * - Strict page breaks with zero label splitting across pages
 */

export const BarcodePrintService = {
  /**
   * Prints the barcode sheet through a dedicated isolated iframe.
   *
   * @param {HTMLElement} printSourceContainer - Container holding the rendered pages
   * @param {object} options
   * @param {function} [options.onComplete]
   */
  printFromElement(printSourceContainer, options = {}) {
    if (!printSourceContainer) {
      console.error("[BarcodePrintService] No print container provided.");
      return;
    }

    const { onComplete } = options;

    // Remove any previous print iframe
    const oldIframe = document.getElementById("malaabis-barcode-print-iframe");
    if (oldIframe && document.body.contains(oldIframe)) {
      document.body.removeChild(oldIframe);
    }

    // Create a new invisible iframe
    const iframe = document.createElement("iframe");
    iframe.id = "malaabis-barcode-print-iframe";
    iframe.style.cssText =
      "position: fixed; right: 0; bottom: 0; width: 0; height: 0; border: none; opacity: 0; pointer-events: none; z-index: -99999;";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;

    // Build the isolated HTML document
    const isolatedHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Malaabis Studio - Barcode Labels</title>
        <style>
          @page {
            size: 210mm 297mm;
            margin: 0mm !important;
          }
          *, *::before, *::after {
            box-sizing: border-box !important;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 210mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
            -webkit-font-smoothing: antialiased;
          }
          .sheet-page {
            width: 210mm !important;
            height: 297mm !important;
            max-height: 297mm !important;
            box-sizing: border-box !important;
            overflow: hidden !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            background: #ffffff !important;
            position: relative !important;
          }
          .sheet-page:last-child {
            page-break-after: auto !important;
            break-after: auto !important;
          }
          .barcode-label-compact {
            box-sizing: border-box !important;
            overflow: hidden !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            background: #ffffff !important;
            color: #000000 !important;
          }
          .barcode-svg-wrapper svg {
            max-width: 100% !important;
            height: auto !important;
            display: block !important;
          }
        </style>
      </head>
      <body>
        ${printSourceContainer.innerHTML}
      </body>
      </html>
    `;

    doc.open();
    doc.write(isolatedHtml);
    doc.close();

    // Trigger print after iframe assets render
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
        if (onComplete) onComplete();
      } catch (err) {
        console.warn("[BarcodePrintService] Iframe print error, falling back:", err);
        window.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 1500);
      }
    }, 250);
  },
};

