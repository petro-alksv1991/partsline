import fs from 'fs';
import path from 'path';

export class FileUpload{
    
    static ensureDir(p: string) {
      if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
    }

    static sanitizeFilename(name: string) {
      const base = path.basename(name).replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '');
      const dot = base.lastIndexOf('.');
      if (dot === -1) return base;
      const namePart = base.slice(0, dot).slice(0, 80); // обрізати дуже довгі назви
      const extPart = base.slice(dot);
      return `${namePart}${extPart}`;
    }
}  