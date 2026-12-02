import { API_BASE_URL, getApiBaseUrl } from "./apiConfig";
import { authFetch } from "./authService";

async function requestJson(path, options = {}) {
  const baseUrl = getApiBaseUrl();
  const response = await authFetch(`${baseUrl}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `Request failed with status ${response.status}`);
  }

  if (response.status === 204) {
    return null;
  }

  return response.json();
}

export async function getProducts() {
  return requestJson("/products");
}

export async function getProductByBarcode(barcode) {
  return requestJson(`/products/barcode/${encodeURIComponent(barcode)}`);
}

export async function createProduct(productData) {
  return requestJson("/products", {
    method: "POST",
    body: JSON.stringify(productData),
  });
}

export async function updateProduct(id, productData) {
  return requestJson(`/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(productData),
  });
}

export async function removeProduct(id) {
  return requestJson(`/products/${id}`, {
    method: "DELETE",
  });
}

export async function resetDatabase() {
  return requestJson("/products/system-reset-database", {
    method: "POST",
  });
}

export async function clearCatalog() {
  return requestJson("/products/catalog/clear", {
    method: "POST",
  });
}

export async function getSettings() {
  return requestJson("/settings");
}

export async function saveSettings(settingsData) {
  return requestJson("/settings", {
    method: "POST",
    body: JSON.stringify(settingsData),
  });
}

export { API_BASE_URL, getApiBaseUrl };