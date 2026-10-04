import { preload } from "react-dom";

/** Starts image downloads as soon as URLs are known, before the page is painted. */
export function preloadPhotos(urls: Array<string | null | undefined>) {
  const unique = [...new Set(urls.filter((url): url is string => Boolean(url)))];
  unique.forEach((url, index) => {
    preload(url, {
      as: "image",
      fetchPriority: index === 0 ? "high" : "low",
    });
  });
}
