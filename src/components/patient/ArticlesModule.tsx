import React, { useEffect, useMemo, useState } from "react";
import { AlertCircle, BookOpen, Bookmark, HeartPulse, Loader2, Search, X } from "lucide-react";
import { useApp } from "../../context/AppContext";
import { api } from "../../services/api";
import type { Article } from "../../shared/types";
import { EmptyState, formatDateId } from "../common/UiPrimitives";

const ARTICLE_CATEGORIES = [
  "Semua",
  "Tersimpan",
  "Tips Kesehatan",
  "Nutrisi",
  "Kesehatan Mental",
  "Penyakit Umum",
  "Kesehatan Anak",
  "Kesehatan Ibu",
  "Gaya Hidup Sehat",
  "Pencegahan Penyakit",
] as const;

export function ArticlesModule() {
  const {
    data,
    isLoadingData,
    dataError,
    selectedArticleId,
    setSelectedArticleId,
    refreshData,
    notify,
  } = useApp();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<string>("Semua");
  const [readingArticle, setReadingArticle] = useState<Article | null>(null);

  const articles = data?.articles ?? [];
  const bookmarkedIds = data?.bookmarkedArticleIds ?? [];

  useEffect(() => {
    if (selectedArticleId && articles.length > 0) {
      const target = articles.find((a) => a.id === selectedArticleId);
      if (target) {
        setReadingArticle(target);
      }
      setSelectedArticleId(null);
    }
  }, [selectedArticleId, articles, setSelectedArticleId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (category === "Tersimpan" && !bookmarkedIds.includes(a.id)) return false;
      if (
        category !== "Semua" &&
        category !== "Tersimpan" &&
        a.category !== category
      ) {
        return false;
      }
      if (
        q &&
        !a.title.toLowerCase().includes(q) &&
        !a.summary.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [articles, bookmarkedIds, category, search]);

  const handleToggleBookmark = async (id: string) => {
    try {
      await api.toggleArticleBookmark(id);
      await refreshData();
      notify("Daftar artikel tersimpan diperbarui.", "info");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Gagal menyimpan artikel.", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[#173B4D]">
          Artikel & Edukasi Kesehatan
        </h1>
        <p className="text-xs sm:text-sm text-[#81909D]">
          Informasi kesehatan tepercaya yang ditinjau oleh dokter & psikolog MediCare+
        </p>
      </div>

      {dataError && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{dataError}</span>
          </div>
          <button
            type="button"
            onClick={refreshData}
            className="px-3 py-1.5 rounded-xl bg-white border border-red-200 text-xs font-semibold text-red-700 shrink-0"
          >
            Muat Ulang
          </button>
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200/80 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#81909D] absolute left-3.5 top-3" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari topik kesehatan, nutrisi, anak, mental..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {ARTICLE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px] ${
                category === cat
                  ? "bg-[#087E8B] text-white"
                  : "bg-[#F5F8FC] text-[#173B4D]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {isLoadingData && articles.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 p-8 flex items-center justify-center gap-2 text-sm text-[#81909D]">
          <Loader2 className="w-5 h-5 animate-spin text-[#087E8B]" />
          <span>Memuat artikel kesehatan...</span>
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="Artikel Tidak Ditemukan"
          description={
            category === "Tersimpan"
              ? "Anda belum menyimpan artikel kesehatan. Klik ikon bookmark pada artikel untuk menyimpannya."
              : "Tidak ada artikel yang cocok dengan kata kunci atau kategori yang dipilih."
          }
          actionLabel="Tampilkan Semua Artikel"
          onAction={() => {
            setSearch("");
            setCategory("Semua");
          }}
        />
      ) : (
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((art) => {
          const isSaved = bookmarkedIds.includes(art.id);
          return (
            <article
              key={art.id}
              className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden flex flex-col justify-between"
            >
              <div>
                {art.imageUrl ? (
                  <img
                    src={art.imageUrl}
                    alt={art.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-40 object-cover bg-[#E8F5F7]"
                  />
                ) : (
                  <div className="w-full h-24 bg-gradient-to-r from-[#E8F5F7] to-[#F5F8FC] px-5 flex items-center justify-between">
                    <HeartPulse className="w-6 h-6 text-[#087E8B]" />
                    <span className="text-xs font-semibold text-[#087E8B]">{art.category}</span>
                  </div>
                )}
                <div className="p-5">
                  <div className="flex items-center gap-2 text-xs text-[#81909D]">
                    <span className="font-semibold text-[#087E8B]">{art.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{art.readMinutes} menit</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateId(art.publishedAt)}</span>
                  </div>
                  <h2 className="text-base font-bold text-[#173B4D] mt-2 leading-snug">
                    {art.title}
                  </h2>
                  <p className="text-xs text-[#81909D] mt-2 leading-relaxed">{art.summary}</p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-[#81909D] truncate">{art.authorName}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label="Simpan artikel"
                    onClick={() => handleToggleBookmark(art.id)}
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
                      isSaved
                        ? "bg-[#E8F5F7] border-[#087E8B] text-[#087E8B]"
                        : "border-slate-200 text-[#81909D]"
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? "fill-[#087E8B]" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReadingArticle(art)}
                    className="px-3.5 py-2 rounded-xl bg-[#087E8B] text-white text-xs font-semibold min-h-[38px]"
                  >
                    Baca
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {/* Article Reader Modal */}
      {readingArticle && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#81909D]">
                  <span className="font-semibold text-[#087E8B]">{readingArticle.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatDateId(readingArticle.publishedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{readingArticle.readMinutes} menit baca</span>
                </div>
                <h2 className="text-xl font-bold text-[#173B4D] mt-2 leading-snug">
                  {readingArticle.title}
                </h2>
                <p className="text-xs text-[#81909D] mt-1">
                  Ditulis oleh {readingArticle.authorName} ({readingArticle.authorRole})
                </p>
              </div>
              <button type="button" onClick={() => setReadingArticle(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {readingArticle.imageUrl && (
              <img
                src={readingArticle.imageUrl}
                alt={readingArticle.title}
                referrerPolicy="no-referrer"
                className="w-full h-56 object-cover rounded-2xl bg-[#E8F5F7]"
              />
            )}

            <div className="space-y-3 text-sm text-[#173B4D] leading-relaxed">
              {readingArticle.content.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
