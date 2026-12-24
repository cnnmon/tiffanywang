import { AnimatePresence, motion } from 'framer-motion';
import { useLayoutEffect, useRef } from 'react';
import FadeImage from './FadeImage';
import InlineLinks from './InlineLinks';
import LazyVideo from './LazyVideo';

function Popover({ item, src, thumbSizes, onClose }) {
  const ref = useRef(null);
  const { width, height } = item;
  const isGif = src.endsWith('.gif');

  // Native modal: handles Escape, focus trapping, and returning focus on close
  useLayoutEffect(() => {
    const dialog = ref.current;
    const { style } = document.body;
    const previous = { overflow: style.overflow, paddingRight: style.paddingRight };
    // Lock scrolling, padding out the scrollbar's width so the page doesn't shift
    style.paddingRight = `${window.innerWidth - document.documentElement.clientWidth}px`;
    style.overflow = 'hidden';
    dialog.showModal();
    dialog.focus();
    return () => {
      dialog.close();
      Object.assign(style, previous);
    };
  }, []);

  return (
    <motion.dialog
      ref={ref}
      tabIndex={-1}
      aria-label="enlarged view"
      onClick={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="fixed inset-0 !m-0 w-screen h-screen max-w-none max-h-none p-0 bg-[#e2dde8]/95 backdrop:bg-transparent outline-none cursor-zoom-out"
    >
      <div className="flex w-full h-full items-center justify-center">
        <motion.div
          initial={{ scale: 0.97 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.12, ease: 'easeOut' }}
          // Fits the viewport, without blowing small files up past 2x
          style={{ width: `min(90vw, ${(80 * width) / height}vh, ${width * 2}px)` }}
        >
          <div className="relative" style={{ aspectRatio: `${width} / ${height}` }}>
            {src.endsWith('.mp4') ? (
              <LazyVideo src={src} className="w-full h-full" />
            ) : (
              <>
                {/* The gallery's already-cached size shows instantly while the large one loads */}
                {item.thumbnailUrl?.endsWith('.mp4') && (
                  <LazyVideo
                    src={item.thumbnailUrl}
                    className="absolute inset-0 w-full h-full duration-0"
                  />
                )}
                {!isGif && (
                  <FadeImage
                    src={src}
                    alt=""
                    width={width}
                    height={height}
                    sizes={thumbSizes}
                    loading="eager"
                    className="absolute inset-0 w-full h-full duration-0"
                  />
                )}
                <FadeImage
                  src={src}
                  alt={item.id}
                  width={width}
                  height={height}
                  sizes="90vw"
                  loading="eager"
                  unoptimized={isGif}
                  className="absolute inset-0 w-full h-full duration-150"
                />
              </>
            )}
          </div>
          <div className="flex justify-between gap-2 text-gray-500 mt-0.5">
            <p>
              <InlineLinks text={item.id} />
            </p>
            <p className="shrink-0">{item.date}</p>
          </div>
        </motion.div>
      </div>
    </motion.dialog>
  );
}

/* Enlarges a gallery item over the page; click anywhere or press Escape to close */
export default function Lightbox({ item, ...props }) {
  return (
    <AnimatePresence>{item && <Popover key={item.id} item={item} {...props} />}</AnimatePresence>
  );
}
