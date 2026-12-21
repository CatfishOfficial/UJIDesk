import { Image as ImageIcon, X } from 'lucide-react';
import type { ImportedPhoto } from '../../../state/importPhoto';

/** "From your photo" in a tool's top bar: the problem came in from a photo, and here it is. */
export function PhotoChip({ photo, open, onToggle }: { photo: ImportedPhoto; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`photo-chip ${open ? 'is-on' : ''}`} onClick={onToggle} aria-expanded={open} title="See the photo this problem came from">
      <img src={photo.image} alt="" aria-hidden="true" />
      <span>From your photo</span>
    </button>
  );
}

/** The photo, larger, beside what UJI read from it: for checking the fields against. */
export function PhotoView({ photo, onHide, onForget }: { photo: ImportedPhoto; onHide: () => void; onForget: () => void }) {
  return (
    <div className="photo-view">
      <img src={photo.image} alt="The photo this problem came from" />
      <p className="small">
        <span className="muted">UJI read:</span> {photo.words || 'nothing it could use.'}
      </p>
      <div className="recog-row">
        <button type="button" className="btn btn-quiet btn-sm" onClick={onHide}>
          <ImageIcon size={14} aria-hidden="true" /> Hide
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={onForget} title="Takes the photo off this tool. It was never saved anywhere.">
          <X size={14} aria-hidden="true" /> Forget this photo
        </button>
      </div>
    </div>
  );
}
