/**
 * Semantic Versioning (SemVer) Parser and Comparator for Malaabis Studio
 * Handles numbers, pre-release tags, and multi-digit version segments (e.g. 1.10.0 > 1.9.9)
 */

export function parseSemVer(versionStr) {
  if (!versionStr || typeof versionStr !== "string") {
    return { major: 0, minor: 0, patch: 0, prerelease: "" };
  }

  // Strip leading 'v' or 'V' and spaces
  const clean = versionStr.trim().replace(/^[vV]/, "");
  const [versionCore, ...preParts] = clean.split("-");
  const prerelease = preParts.join("-");

  const coreParts = versionCore.split(".").map((p) => {
    const num = parseInt(p, 10);
    return isNaN(num) ? 0 : num;
  });

  return {
    major: coreParts[0] || 0,
    minor: coreParts[1] || 0,
    patch: coreParts[2] || 0,
    prerelease: prerelease || "",
  };
}

/**
 * Compares two semantic version strings.
 * @returns {number} 1 if v1 > v2, -1 if v1 < v2, 0 if v1 == v2
 */
export function compareSemVer(v1, v2) {
  const p1 = parseSemVer(v1);
  const p2 = parseSemVer(v2);

  if (p1.major !== p2.major) {
    return p1.major > p2.major ? 1 : -1;
  }
  if (p1.minor !== p2.minor) {
    return p1.minor > p2.minor ? 1 : -1;
  }
  if (p1.patch !== p2.patch) {
    return p1.patch > p2.patch ? 1 : -1;
  }

  // Handle prereleases: a version without a prerelease tag has higher precedence than one with one
  if (!p1.prerelease && p2.prerelease) return 1;
  if (p1.prerelease && !p2.prerelease) return -1;
  if (p1.prerelease && p2.prerelease) {
    return p1.prerelease.localeCompare(p2.prerelease);
  }

  return 0;
}

/**
 * Checks if a newer version is available compared to the installed version.
 */
export function isUpdateAvailable(installedVersion, latestVersion) {
  if (!latestVersion) return false;
  return compareSemVer(latestVersion, installedVersion) > 0;
}

/**
 * Checks if the update is mandatory (installed version is below minimum supported version or flagged)
 */
export function isMandatoryUpdate(installedVersion, minimumSupportedVersion, updateRequiredFlag) {
  if (Boolean(updateRequiredFlag)) return true;
  if (!minimumSupportedVersion) return false;
  return compareSemVer(minimumSupportedVersion, installedVersion) > 0;
}
