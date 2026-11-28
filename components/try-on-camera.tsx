"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Modal } from "./modal";

export function TryOnCamera({ onClose, onPhoto }: { onClose: () => void; onPhoto: (file: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const frame = video.current;
    let active = true;
    let stream: MediaStream | undefined;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        if (frame) frame.srcObject = stream;
      } catch {
        if (active) setError("No se pudo abrir la cámara. Puedes subir una foto desde la galería.");
      }
    })();
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      if (frame) frame.srcObject = null;
    };
  }, []);

  function capture() {
    const frame = video.current;
    if (!frame?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = frame.videoWidth;
    canvas.height = frame.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(frame, 0, 0);
    canvas.toBlob((blob) => {
      if (!video.current) return;
      if (!blob) {
        setError("No se pudo tomar la foto. Inténtalo de nuevo.");
        return;
      }
      onPhoto(new File([blob], "foto.jpg", { type: "image/jpeg" }));
      onClose();
    }, "image/jpeg", .92);
  }

  return <Modal open onClose={onClose} className="studio-camera" titleId="studio-camera-title">
    <div className="panel">
      <header>
        <h2 id="studio-camera-title">Tomar una foto</h2>
        <button type="button" className="icon-button" aria-label="Cerrar cámara" onClick={onClose}><X size={20} /></button>
      </header>
      <p className="studio-photo-guidance" role="note">Busca buena iluminación, evita el contraluz y mantén nítida la zona que quieres vestir.</p>
      <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} aria-label="Vista de la cámara" />
      {error && <p role="alert">{error}</p>}
      <button type="button" className="button button-primary" disabled={!ready} onClick={capture}><Camera size={16} /> Tomar foto</button>
    </div>
  </Modal>;
}
