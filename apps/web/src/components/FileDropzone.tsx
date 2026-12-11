import { useState, type DragEvent } from 'react';

interface Props {
  onFile: (file: File) => void;
}

/** Click to choose a file or drop one. It is a <label> around the file input, so it works by keyboard too. */
export function FileDropzone({ onFile }: Props) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <label
      className={isDragging ? 'dropzone dropzone--active' : 'dropzone'}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          // Allow choosing the same file again.
          event.target.value = '';
        }}
      />
      <svg className="dropzone__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 16V4m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
      </svg>
      <span className="dropzone__title">
        Drop a PDF here or <span className="dropzone__link">choose a file</span>
      </span>
      <span className="dropzone__hint">Your file is processed in memory and never stored.</span>
    </label>
  );
}
