import { motion } from 'framer-motion';
import { useRouter } from 'next/router';
import { useEffect, useMemo, useState } from 'react';
import { MdOpenInNew } from 'react-icons/md';
import { twMerge } from 'tailwind-merge';
import FadeImage from '../../components/FadeImage';
import InlineLinks from '../../components/InlineLinks';
import LazyVideo from '../../components/LazyVideo';
import Lightbox from '../../components/Lightbox';
import files from '../../utils/files.json';
import markdownPreloader from '../../utils/markdownPreloader';
import { formatTime } from '../../utils/time';

// Posts and custom pages go in the writing column; anything with an imageUrl is gallery art
const isWriting = (item) => !item.imageUrl && Boolean(item.blog || item.href);
const getMediaSrc = (item) => item.thumbnailUrl || item.imageUrl || item.thumbnail;
const GALLERY_SIZES = '(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 400px';

// Renders **bold** and _italic_ markup as elements; unmatched markers pass through as-is
const parseInlineMarkup = (text) =>
  text.split(/(\*\*.*?\*\*|_.*?_)/g).map((seg, i) => {
    if (seg.startsWith('**') && seg.endsWith('**')) return <b key={i}>{seg.slice(2, -2)}</b>;
    if (seg.startsWith('_') && seg.endsWith('_')) return <i key={i}>{seg.slice(1, -1)}</i>;
    return seg;
  });

function BlogPreview({ item, blogLink }) {
  const [preview, setPreview] = useState(item.preview || '');
  const [thumbnail, setThumbnail] = useState(item.thumbnail || '');
  const router = useRouter();

  useEffect(() => {
    if (!item.blog) return;
    markdownPreloader.getContentAsync(item.blog).then((text) => {
      const snippet = text
        .split('\n')
        .filter((line) => line.trim() && !/^[#!>]/.test(line))
        .slice(0, 2)
        .join(' ')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[~{}]/g, '');
      setPreview(snippet.length > 140 ? snippet.slice(0, 140) + '...' : snippet);

      const firstImage = text.match(/!\[[^\]]*\]\(([^)]+)\)/);
      setThumbnail(firstImage ? firstImage[1] : '');
    });
  }, [item.blog]);

  return (
    <button
      onClick={() => {
        // Posts elsewhere (e.g. substack) open in a new tab
        if (/^https?:/.test(blogLink)) window.open(blogLink, '_blank', 'noopener');
        else router.push(blogLink);
      }}
      className="flex items-start gap-3 w-full pt-2 pb-3 text-left hover:opacity-50"
    >
      <span className="flex-1 min-w-0 block">
        <a className="font-bold">{item.id}</a>
        {item.subtitle && <i className="text-[#6a3b7b]"> — {item.subtitle}</i>}
        {preview && <p className="text-gray-600 mt-1 line-clamp-3">{parseInlineMarkup(preview)}</p>}
        <p className="text-gray-500 mt-1">{formatTime(item.date)}</p>
      </span>
      {thumbnail && (
        <span className="relative block w-24 h-24 shrink-0 bg-gray-100">
          <FadeImage
            src={thumbnail}
            alt={item.id}
            fill
            sizes="96px"
            quality={50}
            className="object-cover"
          />
        </span>
      )}
    </button>
  );
}

// wrapCaption drops the date below titles too long to share a line with it
function GalleryItem({ item, onZoom, wrapCaption }) {
  const src = getMediaSrc(item);
  const isVideo = src.endsWith('.mp4');

  const media = isVideo ? (
    <LazyVideo src={src} className="w-full h-full" />
  ) : (
    <FadeImage
      src={src}
      alt={item.id}
      width={item.width}
      height={item.height}
      sizes={GALLERY_SIZES}
      unoptimized={src.endsWith('.gif')}
      className="w-full"
    />
  );

  // Clicking opens the item's `link` or `href` in a new tab if there is one, otherwise
  // enlarges the file in place.
  // Modified clicks (e.g. cmd-click) still open the raw original in a new tab
  const link = item.link || item.href;
  const handleClick = (e) => {
    if (link || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onZoom(item);
  };

  return (
    <div>
      <a
        href={link || item.imageUrl || src}
        onClick={handleClick}
        target="_blank"
        rel="noopener noreferrer"
        className={`relative group block transition-opacity hover:opacity-70 ${link ? 'cursor-ne-resize' : 'cursor-zoom-in'}`}
      >
        {/* Reserves the media's true aspect ratio (measured into files.json by
              scripts/measure-media.mjs) so masonry columns never shift as items load */}
        <div style={{ aspectRatio: `${item.width} / ${item.height}` }}>{media}</div>
        {link && (
          <MdOpenInNew className="absolute top-2 right-2 w-4 h-4 text-white drop-shadow opacity-0 group-hover:opacity-100 transition-opacity" />
        )}
      </a>
      <div
        className={`flex justify-between gap-x-2 text-gray-500 mt-0.5 ${wrapCaption ? 'flex-wrap' : ''}`}
      >
        <p>
          <InlineLinks text={item.id} />
        </p>
        <p className="shrink-0">{item.date}</p>
      </div>
    </div>
  );
}

// One interleaved feed of rows on phones, two columns on tablets, three once the writing column
// moves to the side
function useColumnCount() {
  const [count, setCount] = useState(2);
  useEffect(() => {
    const tablet = window.matchMedia('(min-width: 640px)');
    const desktop = window.matchMedia('(min-width: 1024px)');
    const update = () => setCount(desktop.matches ? 3 : tablet.matches ? 2 : 1);
    update();
    tablet.addEventListener('change', update);
    desktop.addEventListener('change', update);
    return () => {
      tablet.removeEventListener('change', update);
      desktop.removeEventListener('change', update);
    };
  }, []);
  return count;
}

// Places each item in the currently shortest column so the columns end up roughly even
function toColumns(items, count) {
  const cols = Array.from({ length: count }, () => ({ height: 0, items: [] }));
  items.forEach((item, order) => {
    const col = cols.reduce((min, c) => (c.height < min.height ? c : min));
    col.items.push({ item, order });
    col.height += item.height / item.width + 0.2; // + caption
  });
  return cols.map((col) => col.items);
}

const WIDE_RATIO = 1.25; // Landscape enough to get a row to itself
const MIN_ROW_RATIO = 1.1; // Rows narrower than this (width / height) would be too tall on a phone

// Groups the phone feed into rows: writing and landscape art stand alone, while taller art
// waits for the next tall piece so they can share a row
function toRows(items) {
  const rows = [];
  let pending = [];
  let pendingRatio = 0;
  items.forEach((item) => {
    const ratio = item.width / item.height;
    if (isWriting(item) || ratio >= WIDE_RATIO) {
      rows.push([item]);
      return;
    }
    pending.push(item);
    pendingRatio += ratio;
    if (pending.length > 1 && pendingRatio >= MIN_ROW_RATIO) {
      rows.push(pending);
      pending = [];
      pendingRatio = 0;
    }
  });
  if (pending.length > 0) rows.push(pending);
  return rows;
}

// Items grow in proportion to their aspect ratio, so everything in a row is the same height.
// A leftover row of tall art is narrowed rather than stretched
function ArtRow({ items, onZoom }) {
  const ratio = items.reduce((sum, item) => sum + item.width / item.height, 0);
  return (
    <div
      className="flex items-start gap-3"
      style={{ width: `${Math.min(1, ratio / WIDE_RATIO) * 100}%` }}
    >
      {items.map((item) => (
        <div key={item.id} className="min-w-0" style={{ flex: `${item.width / item.height} 1 0%` }}>
          <GalleryItem item={item} onZoom={onZoom} wrapCaption={items.length > 1} />
        </div>
      ))}
    </div>
  );
}

// Verb shown in the intro sentence → tag used in files.json
const TAGS = [
  ['drawn', 'drawing'],
  ['written', 'writing'],
  ['modeled', 'model'],
  ['programmed', 'program'],
  ['designed', 'design'],
];

const FadeIn = ({ order, children }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: order * 0.01 }}
  >
    {children}
  </motion.div>
);

export default function Filesys() {
  // One tag at a time; clicking the active tag deselects it (shows everything)
  const [selectedTag, setSelectedTag] = useState(null);

  const toggleTag = (tag) => setSelectedTag((prev) => (prev === tag ? null : tag));

  const [zoomed, setZoomed] = useState(null);
  const columnCount = useColumnCount();

  const { feed, writing, columns } = useMemo(() => {
    const visible = files.filter(
      (item) => !item.wip && !item.hidden && (!selectedTag || item.tags?.includes(selectedTag)),
    );
    const art = visible.filter((item) => !isWriting(item) && getMediaSrc(item));
    return {
      feed: toRows(visible.filter((item) => isWriting(item) || getMediaSrc(item))),
      writing: visible.filter(isWriting),
      columns: art.length > 0 ? toColumns(art, columnCount) : [],
    };
  }, [selectedTag, columnCount]);

  const isFeed = columnCount === 1;

  return (
    <div className="space-y-4">
      {/* Phones: writing and art interleaved in roughly files.json order */}
      {isFeed && (
        <div className="flex flex-col gap-6">
          {feed.map((row, order) => (
            <FadeIn key={row[0].id} order={order}>
              {isWriting(row[0]) ? (
                <BlogPreview item={row[0]} blogLink={row[0].href || `/files/${row[0].id}`} />
              ) : (
                <ArtRow items={row} onZoom={setZoomed} />
              )}
            </FadeIn>
          ))}
        </div>
      )}
      {/* Art on the left, writing on the right; writing stacks on top on tablets.
          If a filter empties one side, the other takes the full width */}
      {!isFeed && (
        <div className="flex flex-col lg:flex-row gap-8">
          {writing.length > 0 && (
            <section
              aria-label="writing"
              className={twMerge(
                'flex flex-col gap-3',
                columns.length > 0
                  ? 'lg:order-last lg:w-80 lg:shrink-0 lg:self-start lg:sticky lg:top-10'
                  : 'w-full max-w-2xl',
              )}
            >
              {writing.map((item, order) => (
                <FadeIn key={item.id} order={order}>
                  <BlogPreview item={item} blogLink={item.href || `/files/${item.id}`} />
                </FadeIn>
              ))}
            </section>
          )}
          {columns.length > 0 && (
            <section aria-label="art" className="flex flex-1 min-w-0 items-start gap-3">
              {columns.map((col, colIndex) => (
                <div key={colIndex} className="flex flex-col flex-1 min-w-0 gap-4">
                  {col.map(({ item, order }) => (
                    <FadeIn key={item.id} order={order}>
                      <GalleryItem item={item} onZoom={setZoomed} />
                    </FadeIn>
                  ))}
                </div>
              ))}
            </section>
          )}
        </div>
      )}
      <Lightbox
        item={zoomed}
        src={zoomed && (zoomed.imageUrl || getMediaSrc(zoomed))}
        thumbSizes={GALLERY_SIZES}
        onClose={() => setZoomed(null)}
      />
    </div>
  );
}

Filesys.wide = true;
