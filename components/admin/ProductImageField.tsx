'use client';
import { useState } from 'react';

export default function ProductImageField({ urls, setUrls }) {
  const accept = 'image/*' 
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setErr(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/products/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || 'Помилка завантаження');
      setUrls([...urls, data.url]);
    } catch (e: any) {
      setErr(e?.message || 'Не вдалося завантажити файл');
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  }

   const remove = async (path) => {
     setErr(null);
    try{
      const res = await fetch('/api/products/upload', 
        {
          method: "DELETE", 
          body: JSON.stringify({path})
        }); 
         const data = await res.json();
        if (!res.ok) throw new Error(data?.message || 'Помилка видалення');
      const removePath = urls.filter(item => item != path);
      setUrls(removePath);
    }catch(e){
       setErr(e?.message || 'Не вдалося завантажити файл');
    }
  }

  return (
    <div className="space-y-2">
      <div className="space-y-2">
          <label className="block text-sm font-medium">Фото товару</label>
          <div className='flex flex-row gap-2 flex-wrap'>
            { urls.length > 0 &&
                urls.map((item, index) => (
                  <div key={index} className='relative'>
                    <button type='button' className='absolute -right-2 -top-2' onClick={()=> remove(item)}>
                     <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="w-5 h-5 fill-black">
                      <path d="M256 48a208 208 0 1 1 0 416 208 208 0 1 1 0-416zm0 464a256 256 0 1 0 0-512 256 256 0 1 0 0 512zM167 167c-9.4 9.4-9.4 24.6 0 33.9l55 55-55 55c-9.4 9.4-9.4 24.6 0 33.9s24.6 9.4 33.9 0l55-55 55 55c9.4 9.4 24.6 9.4 33.9 0s9.4-24.6 0-33.9l-55-55 55-55c9.4-9.4 9.4-24.6 0-33.9s-24.6-9.4-33.9 0l-55 55-55-55c-9.4-9.4-24.6-9.4-33.9 0z"/>
                     </svg>
                    </button>
                    <img src={item}  alt="preview" className="h-20 w-20 rounded object-cover border" />
                  </div>
                ))
            }  
          </div>
         
          <input
            type="file"
            accept={accept}
            disabled={loading}
            onChange={handleFile}
            className="block w-full text-sm file:mr-3 file:rounded file:border file:px-3 file:py-1.5 file:bg-white hover:file:bg-gray-50"
        />

          {loading && <div className="text-sm text-gray-500">Завантаження…</div>}
          {err && <div className="text-sm text-red-600">{err}</div>}
      </div>
    </div>
  );
}