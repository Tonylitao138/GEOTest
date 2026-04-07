'use client';

import { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, Upload, Trash2, FolderPlus, Plus, X, CheckCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { useRouter } from 'next/navigation';

const API_BASE = '';

interface Album { name: string; count: number; }
interface GalleryImage {
  id: string;
  albumName: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
}

export default function GalleryPage() {
  const router = useRouter();
  const [albums, setAlbums] = useState<Album[]>([]);
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [activeAlbum, setActiveAlbum] = useState('all');
  const [showAlbumInput, setShowAlbumInput] = useState(false);
  const [albumName, setAlbumName] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadGallery();
  }, [router]);

  async function loadGallery() {
    try {
      const data = await apiFetch<{ albums: Album[]; images: GalleryImage[] }>('/gallery');
      setAlbums(data.albums);
      setImages(data.images);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files?.length) return;
    setUploading(true);
    setFeedback('');
    try {
      const form = new FormData();
      const targetAlbum = activeAlbum === 'all' ? '默认相册' : activeAlbum;
      form.append('albumName', targetAlbum);
      for (const f of Array.from(files)) {
        form.append('files', f);
      }
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`${API_BASE}/api/v1/gallery/upload`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        body: form,
      });
      const json = await res.json();
      if (json.success) {
        setFeedback(`成功上传 ${json.data.length} 张图片`);
        await loadGallery();
      } else {
        setFeedback('上传失败：' + (json.error?.message || '未知错误'));
      }
    } catch (err: any) {
      setFeedback('上传失败：' + err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function deleteImage(id: string) {
    try {
      await apiFetch(`/gallery/${id}`, { method: 'DELETE' });
      setImages((prev) => prev.filter((img) => img.id !== id));
      rebuildAlbums(images.filter((img) => img.id !== id));
      setFeedback('图片已删除');
    } catch {}
  }

  async function deleteAlbum(name: string) {
    try {
      await apiFetch(`/gallery/album/${encodeURIComponent(name)}`, { method: 'DELETE' });
      await loadGallery();
      if (activeAlbum === name) setActiveAlbum('all');
      setFeedback(`相册「${name}」已删除`);
    } catch {}
  }

  function rebuildAlbums(imgs: GalleryImage[]) {
    const map = new Map<string, number>();
    for (const img of imgs) map.set(img.albumName, (map.get(img.albumName) || 0) + 1);
    setAlbums(Array.from(map.entries()).map(([name, count]) => ({ name, count })));
  }

  function addAlbumPlaceholder() {
    const name = albumName.trim();
    if (!name) return;
    if (!albums.some((a) => a.name === name)) {
      setAlbums((prev) => [...prev, { name, count: 0 }]);
    }
    setActiveAlbum(name);
    setAlbumName('');
    setShowAlbumInput(false);
  }

  const filtered = activeAlbum === 'all' ? images : images.filter((img) => img.albumName === activeAlbum);

  if (loading) return <div className="flex items-center justify-center h-full text-muted-foreground">加载中...</div>;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-foreground">项目图像库</h1>
          <p className="text-sm text-muted-foreground mt-1">上传企业图片，生成文章时自动插入相关配图</p>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setShowAlbumInput(true)} className="flex items-center gap-2 px-4 py-2 bg-card border border-border text-foreground rounded-lg hover:bg-muted/50 text-sm font-medium transition-colors cursor-pointer">
            <FolderPlus size={16} />
            创建相册
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-2 px-4 py-2 bg-foreground text-background rounded-lg hover:bg-foreground/90 text-sm font-medium transition-colors cursor-pointer disabled:opacity-50">
            <Upload size={16} />
            {uploading ? '上传中...' : '上传图片'}
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleUpload} />
        </div>
      </div>

      {feedback && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
          feedback.startsWith('上传失败') ? 'bg-red-500/10 border border-red-500/20 text-red-600' : 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-600'
        }`}>
          <CheckCircle size={14} /> {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="col-span-1 bg-card rounded-lg border border-border p-4 h-[calc(100vh-14rem)]">
          <h3 className="text-sm font-medium text-muted-foreground mb-4 px-2">相册分类</h3>

          {showAlbumInput && (
            <div className="flex items-center gap-2 mb-3 px-2">
              <input value={albumName} onChange={(e) => setAlbumName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addAlbumPlaceholder()} placeholder="相册名称" autoFocus className="flex-1 px-2 py-1.5 text-sm border border-border rounded-md focus:outline-none focus:ring-1 focus:ring-foreground/50" />
              <button onClick={addAlbumPlaceholder} className="text-foreground hover:text-foreground cursor-pointer"><Plus size={16} /></button>
              <button onClick={() => { setShowAlbumInput(false); setAlbumName(''); }} className="text-muted-foreground hover:text-muted-foreground cursor-pointer"><X size={16} /></button>
            </div>
          )}

          <div className="space-y-1">
            <button
              onClick={() => setActiveAlbum('all')}
              className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${activeAlbum === 'all' ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted/50'}`}
            >
              <div className="flex items-center gap-2">
                <ImageIcon size={16} className="text-muted-foreground" />
                <span>全部图片</span>
              </div>
              <span className="text-xs text-muted-foreground">{images.length}</span>
            </button>
            {albums.map((album) => (
              <div key={album.name} className="group flex items-center">
                <button
                  onClick={() => setActiveAlbum(album.name)}
                  className={`flex-1 flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${activeAlbum === album.name ? 'bg-muted text-foreground' : 'text-foreground hover:bg-muted/50'}`}
                >
                  <div className="flex items-center gap-2">
                    <ImageIcon size={16} className="text-muted-foreground" />
                    <span>{album.name}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{album.count}</span>
                </button>
                <button onClick={() => deleteAlbum(album.name)} className="p-1 text-muted-foreground/60 hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          {albums.length === 0 && !showAlbumInput && (
            <p className="text-xs text-muted-foreground text-center mt-6">暂无相册，上传图片后自动创建</p>
          )}
        </div>

        <div className="col-span-1 md:col-span-3 bg-card rounded-lg border border-border p-6 h-[calc(100vh-14rem)] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-3">
              <ImageIcon size={40} className="text-gray-200" />
              <p className="text-sm">暂无图片，点击上方「上传图片」添加</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center justify-center gap-2 aspect-square rounded-lg border-2 border-dashed border-border hover:border-border hover:bg-muted/50 transition-colors group cursor-pointer">
                <div className="w-10 h-10 rounded-full bg-muted/80 text-foreground flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Plus size={20} />
                </div>
                <span className="text-sm font-medium text-muted-foreground group-hover:text-foreground">上传图片</span>
              </button>

              {filtered.map((img) => (
                <div key={img.id} className="group relative aspect-square rounded-lg overflow-hidden border border-border bg-muted">
                  <img src={`${API_BASE}${img.filePath}`} alt={img.fileName} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-3">
                    <div className="flex justify-end">
                      <button onClick={() => deleteImage(img.id)} className="p-1.5 bg-card/20 hover:bg-destructive/100 text-background rounded-md transition-colors backdrop-blur-sm cursor-pointer">
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div>
                      <span className="text-background text-xs truncate drop-shadow-md font-medium block">{img.fileName}</span>
                      <span className="text-background/70 text-[10px]">{(img.fileSize / 1024).toFixed(0)} KB</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
