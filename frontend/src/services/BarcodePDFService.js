import jsPDF from "jspdf";
import html2canvas from "html2canvas";
import { shareOrSaveFile } from "../utils/platformActions";

/**
 * High-definition PDF generation service for bulk barcode sheets (A4).
 * Supports browser download and native iOS/Android sharing & printing.
 */
export const BarcodePDFService = {
  /**
   * Generates an A4 PDF from rendered sheet page DOM elements.
   *
   * @param {Array<HTMLElement>} pageElements - Array of A4 DOM elements
   * @param {object} options
   * @param {string} [options.fileName] - Name of generated file
   * @param {function} [options.onProgress] - Progress callback ({ current, total, status })
   * @returns {Promise<string>} File name or URI
   */
  async generateAndSave(pageElements = [], options = {}) {
    if (!pageElements || pageElements.length === 0) {
      throw new Error("No page elements provided for barcode PDF generation.");
    }

    const {
      fileName = `Barcode-Sheet-${new Date().toISOString().slice(0, 10)}.pdf`,
      onProgress = () => {},
    } = options;

    const totalPages = pageElements.length;
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    for (let i = 0; i < totalPages; i++) {
      const pageEl = pageElements[i];
      if (onProgress) {
        onProgress({
          current: i + 1,
          total: totalPages,
          status: `Rendering page ${i + 1} of ${totalPages}...`,
        });
      }

      // Small async pause to yield to event loop and update UI progress
      await new Promise((resolve) => setTimeout(resolve, 30));

      const canvas = await html2canvas(pageEl, {
        scale: 2.5, // 300+ DPI equivalent sharpness for crisp 1D barcodes
        useCORS: true,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: 794, // Standard A4 pixel width at 96 DPI
      });

      const imgData = canvas.toDataURL("image/jpeg", 0.98);

      if (i > 0) {
        pdf.addPage("a4", "portrait");
      }

      pdf.addImage(imgData, "JPEG", 0, 0, 210, 297, undefined, "FAST");
    }

    if (onProgress) {
      onProgress({
        current: totalPages,
        total: totalPages,
        status: "Saving PDF...",
      });
    }

    return shareOrSaveFile({
      fileName,
      base64Data: pdf.output("datauristring"),
      blob: pdf.output("blob"),
      mimeType: "application/pdf",
      title: "Share Barcode Sheet PDF",
      text: `Malaabis Studio Barcode Labels (${totalPages} pages)`,
      dialogTitle: "Print or Share Barcode Sheet",
    });
  },
};

