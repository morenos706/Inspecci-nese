"use client";

import { useEffect, useState } from "react";

export type DeviceLocation = { latitude?: number; longitude?: number; accuracy?: number; status: "PENDING" | "OBTAINED" | "DENIED" | "UNAVAILABLE" };

/** Ubicación del dispositivo (opcional en el Plan Navidad): se pide una vez al abrir el formulario. */
export function useDeviceLocation(): [DeviceLocation, () => void] {
  const [location, setLocation] = useState<DeviceLocation>({ status: "PENDING" });
  function request() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return setLocation({ status: "UNAVAILABLE" });
    navigator.geolocation.getCurrentPosition(
      (p) => setLocation({ status: "OBTAINED", latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => setLocation({ status: e.code === e.PERMISSION_DENIED ? "DENIED" : "UNAVAILABLE" }),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }
  useEffect(() => {
    const frame = requestAnimationFrame(request);
    return () => cancelAnimationFrame(frame);
  }, []);
  return [location, request];
}

/** UUID del registro generado en el teléfono: evita duplicados si el envío se reintenta. */
export const newClientId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ ((Math.random() * 16) >> (Number(c) / 4))).toString(16));

/** Reduce una foto a máx. 1600 px y la convierte a JPEG (data URL) en el teléfono. */
export async function shrinkPhoto(file: File, max = 1600, quality = 0.8): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
