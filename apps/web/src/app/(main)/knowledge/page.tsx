'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, ApiError } from '@/lib/api';
import { getUser } from '@/lib/auth';
import { PageLoading, EmptyState } from '@/components/ui';

interface Doc {
  id: string;
  title: string;
  sourceType: string;
  status: string;
  createdAt: string;
}

export default function KnowledgePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!getUser()) { router.replace('/login'); return; }
    loadDocs();
  }, [router]);

  async function loadDocs() {
    try {
      const data = await apiFetch<Doc[]>('/knowledge');
      setDocs(data);
    } catch (err: any) {
      if (err instanceof ApiError && err.code === '3001') {
        setError('请先配置企业信息');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');

    const formData = new FormData();
    formData.append('file', file);

    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch('/api/v1/knowledge/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || '上传失败');
      await loadDocs();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/knowledge/${id}`, { method: 'DELETE' });
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) return <PageLoading />;

  return (
      <div className="space-y-6 max-w-5xl mx-auto">
        <h1 className="text-xl font-semibold text-foreground">项目知识库</h1>
        {error && <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-sm text-destructive">{error}</div>}

        <div className="flex items-center gap-3">
          <input ref={fileRef} type="file" accept=".pdf,.docx,.md,.txt" onChange={handleUpload} className="hidden" />
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="px-4 py-2 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] text-sm font-medium hover:opacity-90 disabled:opacity-50">
            {uploading ? '上传中...' : '上传文档'}
          </button>
          <span className="text-xs text-[var(--muted-foreground)]">支持 PDF、Word、Markdown 格式</span>
        </div>

        {docs.length === 0 ? (
          <EmptyState icon="📚" title="知识库为空" description="请上传文档作为 AI 生成内容的参考素材" />
        ) : (
          <>
            <div className="space-y-2">
              {docs.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between p-3 border border-[var(--border)] rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-xs px-2 py-0.5 rounded bg-[var(--muted)] text-[var(--muted-foreground)] uppercase">{doc.sourceType}</span>
                    <span className="text-sm font-medium">{doc.title}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs ${doc.status === 'READY' ? 'text-emerald-600' : doc.status === 'FAILED' ? 'text-destructive' : 'text-foreground/80'}`}>
                      {doc.status === 'READY' ? '已就绪' : doc.status === 'FAILED' ? '处理失败' : '处理中'}
                    </span>
                    <button onClick={() => handleDelete(doc.id)} className="text-xs text-[var(--destructive)] hover:underline">删除</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-[var(--border)]">
              <button
                onClick={() => router.push('/topics')}
                className="px-5 py-2.5 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] text-sm font-medium hover:opacity-90"
              >
                下一步：生成选题 →
              </button>
              <button
                onClick={() => router.push('/company')}
                className="px-5 py-2.5 rounded-md border border-[var(--border)] text-sm font-medium hover:border-[var(--primary)] hover:text-[var(--primary)] transition-colors"
              >
                返回企业配置
              </button>
            </div>
          </>
        )}

        <div className="p-4 rounded-lg bg-[var(--muted)] text-xs text-[var(--muted-foreground)] space-y-1">
          <p className="font-medium text-[var(--foreground)]">流程提示</p>
          <p>1. 企业配置 → 2. <strong>导入知识库（当前）</strong> → 3. 生成选题 → 4. 生成内容 → 5. 质量检查 → 6. 发布</p>
          <p>上传的文档将作为 AI 生成内容时的参考素材，提升内容与企业的相关性。</p>
        </div>
      </div>
  );
}
