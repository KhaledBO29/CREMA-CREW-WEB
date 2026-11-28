"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Modal } from "@/components/modal";

export function BodyCamera({ open, onClose, onPhoto }: { open: boolean; onClose: () => void; onPhoto: (file: File) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    const frame = video.current;
    let active = true;
    let stream: MediaStream | undefined;
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (!active) return stream.getTracks().forEach((track) => track.stop());
        if (frame) frame.srcObject = stream;
      } catch {
        if (active) setError("No pude abrir la cámara. Puedes cargar una foto desde la galería.");
      }
    };
    void Promise.resolve().then(start);
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
      if (frame) frame.srcObject = null;
    };
  }, [open]);
  function close() {
    setReady(false);
    setError("");
    onClose();
  }
  function takePhoto() {
    const frame = video.current;
    if (!frame?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = frame.videoWidth;
    canvas.height = frame.videoHeight;
    canvas.getContext("2d")?.drawImage(frame, 0, 0);
    canvas.toBlob((data) => {
      if (!data) return setError("No se pudo capturar la foto.");
      onPhoto(new File([data], "cuerpo-completo.jpg", { type: "image/jpeg" }));
      close();
    }, "image/jpeg", .92);
  }
  return <Modal open={open} onClose={close} className="outfit-camera" titleId="outfit-camera-title">
    {open && <div className="panel">
      <header><h2 id="outfit-camera-title">Foto de cuerpo completo</h2><button type="button" className="icon-button" aria-label="Cerrar cámara" onClick={close}><X size={21} /></button></header>
      <p className="studio-photo-guidance" role="note">Busca buena iluminación, evita el contraluz y mantén visible todo el cuerpo.</p>
      <video ref={video} autoPlay playsInline muted onLoadedData={() => setReady(true)} aria-label="Vista de la cámara" />
      <p>Colócate de frente y deja espacio para la cabeza y ambos pies.</p>
      {error && <p role="alert">{error}</p>}
      <button type="button" className="button button-primary" disabled={!ready} onClick={takePhoto}><Camera size={18} /> Tomar foto</button>
    </div>}
  </Modal>;
}
