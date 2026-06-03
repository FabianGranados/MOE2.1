import { useCallback, useState } from 'react';

// Arrastrar-y-soltar archivos sobre cualquier contenedor.
// Devuelve { isOver, dropProps } — esparce dropProps en el contenedor y usa
// isOver para resaltar. onFile recibe el primer archivo válido (imagen por
// defecto). Es puramente aditivo: no reemplaza el clic, sólo lo complementa.
export function useFileDrop(onFile, { accept = 'image/' } = {}) {
  const [isOver, setIsOver] = useState(false);

  const onDragOver = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    setIsOver(true);
  }, []);

  const onDragLeave = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    // sólo apagar el resaltado si el cursor salió del contenedor, no si pasó a un hijo
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsOver(false);
  }, []);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOver(false);
    const file = Array.from(e.dataTransfer?.files || []).find(
      (f) => !accept || f.type.startsWith(accept)
    );
    if (file) onFile(file);
  }, [onFile, accept]);

  return { isOver, dropProps: { onDragOver, onDragLeave, onDrop } };
}
