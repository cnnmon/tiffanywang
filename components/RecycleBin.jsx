import { ConvexHttpClient } from 'convex/browser';
import { makeFunctionReference } from 'convex/server';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CONVEX_URL, NOTE_EMAIL } from '../utils/constants';
import Sparkles from './Sparkles';

const DIR = '/12-26-design';

// All bin art lives on a 100x160 pixel frame, drawn at --s screen px per art px.
const u = (n) => `calc(var(--s) * ${n}px)`;

// Content bounding boxes [left, top, right, bottom] inside each 100x100 crumple sprite
const CRUMPLE_ART = {
  a: { src: `${DIR}/crumple.png`, box: [38, 36, 59, 56] },
  b: { src: `${DIR}/crumple-2.png`, box: [40, 30, 64, 54] },
};

// Where each crumple's content sits on the bin frame (top-left, in art px). Later = on top.
const CRUMPLES = [
  { art: 'a', x: 19, y: 70 },
  { art: 'b', x: 55, y: 66, flip: true },
  { art: 'b', x: 35, y: 63 },
  { art: 'a', x: 45, y: 54, flip: true },
];

// uncrumple-sprite.png: 8 frames of 100x100 in a row. Frame 0 matches crumple-2.png,
// the last frame is a flat sheet whose 1px outline spans x 10..83, y 15..67.
const FRAMES = 8;
const FRAME_MS = 85;
const FRAME0_CENTER = { x: 52, y: 42 };
const SHEET = { x: 10, y: 15, w: 74, h: 53 };
const SHEET_CENTER = { x: SHEET.x + SHEET.w / 2, y: SHEET.y + SHEET.h / 2 };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function noteScale() {
  const byWidth = Math.floor((window.innerWidth - 24) / SHEET.w);
  const byHeight = Math.floor((window.innerHeight - 48) / SHEET.h);
  return Math.max(3, Math.min(6, byWidth, byHeight));
}

const leaveNote = makeFunctionReference('notes:leave');
let convex = null;

async function deliverNote({ message, from }) {
  if (!CONVEX_URL) throw new Error('NEXT_PUBLIC_CONVEX_URL is not set');
  convex ??= new ConvexHttpClient(CONVEX_URL);
  await convex.mutation(leaveNote, {
    message,
    from: from || undefined,
    page: window.location.pathname,
  });
}

/** A crumpled note that flies out of the bin, uncrumples into a sheet you can write on. */
function Note({ origin, onDone }) {
  const [S] = useState(noteScale);
  const [frame, setFrame] = useState(0);
  const [phase, setPhase] = useState('opening'); // opening | open | sending | closing
  const [message, setMessage] = useState('');
  const [from, setFrom] = useState('');
  const [error, setError] = useState('');
  const controls = useAnimationControls();
  const alive = useRef(true);
  const textareaRef = useRef(null);

  // Transform (relative to the resting, centered position) that puts frame 0's crumple
  // exactly over the crumple that was clicked in the bin.
  const [{ k, rest, start }] = useState(() => {
    const k = origin.scale / S;
    return {
      k,
      rest: { x: (50 - SHEET_CENTER.x) * S, y: (50 - SHEET_CENTER.y) * S },
      start: {
        x: origin.x - window.innerWidth / 2 - (FRAME0_CENTER.x - 50) * S * k,
        y: origin.y - window.innerHeight / 2 - (FRAME0_CENTER.y - 50) * S * k,
        scale: k,
      },
    };
  });

  const playFrames = useCallback(async (from, to) => {
    const step = from < to ? 1 : -1;
    for (let f = from; f !== to + step; f += step) {
      if (!alive.current) return;
      setFrame(f);
      await wait(FRAME_MS);
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    (async () => {
      await controls.start({
        x: rest.x,
        y: rest.y,
        scale: 1,
        rotate: [0, -6, 0],
        transition: { duration: 0.45, ease: [0.2, 0.8, 0.25, 1] },
      });
      await playFrames(0, FRAMES - 1);
      if (alive.current) setPhase('open');
    })();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase === 'open') textareaRef.current?.focus();
  }, [phase]);

  const close = useCallback(
    async (result) => {
      setPhase('closing');
      await wait(150);
      await playFrames(FRAMES - 1, 0);
      if (!alive.current) return;
      await controls.start({
        x: [rest.x, (rest.x + start.x) / 2, start.x],
        y: [rest.y, Math.min(rest.y, start.y) - 80, start.y],
        scale: [1, (1 + k) / 2, k],
        rotate: [0, 90, 200],
        transition: { duration: 0.55, ease: 'easeIn' },
      });
      onDone(result);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controls, playFrames, onDone],
  );

  const send = async () => {
    if (!message.trim()) {
      textareaRef.current?.focus();
      return;
    }
    setPhase('sending');
    setError('');
    try {
      await deliverNote({ message: message.trim(), from: from.trim() });
      close(true);
    } catch {
      setError(`hm, that didn't go through. try ${NOTE_EMAIL}?`);
      setPhase('open');
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && phase === 'open') close(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, close]);

  const editable = phase === 'open' || phase === 'sending';
  const fontSize = S >= 5 ? 18 : 16;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-label="leave tiffany a note">
      <motion.div
        className="absolute inset-0 bg-white/25 backdrop-blur-[2px]"
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === 'closing' ? 0 : 1 }}
        transition={{ duration: 0.3 }}
        onClick={() => phase === 'open' && close(false)}
      />
      <motion.div
        className="absolute left-1/2 top-1/2"
        style={{ width: 100 * S, height: 100 * S, marginLeft: -50 * S, marginTop: -50 * S }}
        initial={start}
        animate={controls}
      >
        <div
          className="pixelated absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: `url(${DIR}/uncrumple-sprite.png)`,
            backgroundSize: `${FRAMES * 100 * S}px ${100 * S}px`,
            backgroundPosition: `${-frame * 100 * S}px 0`,
          }}
        />
        <AnimatePresence>
          {editable && (
            <motion.form
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.2 }}
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="absolute flex flex-col gap-2"
              style={{
                left: (SHEET.x + 1) * S,
                top: (SHEET.y + 1) * S,
                width: (SHEET.w - 2) * S,
                height: (SHEET.h - 2) * S,
                padding: Math.round(S * 2.5),
                fontSize,
                textShadow: 'none',
              }}
            >
              <textarea
                ref={textareaRef}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
                }}
                placeholder="leave me a note ⊹ ࣪ ˖"
                maxLength={2000}
                disabled={phase === 'sending'}
                className="flex-1 w-full resize-none bg-transparent outline-none leading-snug placeholder:text-[var(--accent)] placeholder:opacity-60"
              />
              <input
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                placeholder="— from (optional)"
                maxLength={120}
                disabled={phase === 'sending'}
                className="w-full bg-transparent outline-none border-b border-dashed border-[var(--accent)]/40 placeholder:text-[var(--accent)] placeholder:opacity-60"
              />
              {error && <p className="text-[0.8em] text-red-700 leading-tight">{error}</p>}
              <div className="flex justify-between items-center text-[var(--accent)]">
                <button
                  type="button"
                  onClick={() => close(false)}
                  disabled={phase === 'sending'}
                  className="hover:opacity-50"
                >
                  crumple it
                </button>
                <button
                  type="submit"
                  disabled={phase === 'sending'}
                  className="font-bold italic hover:opacity-50"
                >
                  {phase === 'sending' ? 'tossing…' : 'toss it in ↵'}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

function Crumple({ art, x, y, flip, hidden, onOpen, index }) {
  const { src, box } = CRUMPLE_ART[art];
  const [l, t, r, b] = box;
  return (
    <motion.button
      type="button"
      aria-label="open a crumpled note"
      title="open me!"
      onClick={(e) => onOpen(index, e.currentTarget)}
      className="absolute block outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      style={{
        left: u(x),
        top: u(y),
        width: u(r - l),
        height: u(b - t),
        visibility: hidden ? 'hidden' : 'visible',
        zIndex: 2,
      }}
      whileHover={{ y: -6, rotate: flip ? 6 : -6 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 400, damping: 15 }}
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="pixelated absolute max-w-none pointer-events-none"
        style={{
          left: u(-l),
          top: u(-t),
          width: u(100),
          height: u(100),
          transform: flip ? 'scaleX(-1)' : undefined,
          transformOrigin: `${u(l + (r - l) / 2)} center`,
        }}
      />
    </motion.button>
  );
}

export default function RecycleBin() {
  const [active, setActive] = useState(null); // { index, x, y, scale }
  const [opened, setOpened] = useState(false);
  const [toast, setToast] = useState('');
  const binControls = useAnimationControls();

  const open = (index, el) => {
    if (active) return;
    const rect = el.getBoundingClientRect();
    const [l, , r] = CRUMPLE_ART[CRUMPLES[index].art].box;
    setActive({
      index,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      scale: rect.width / (r - l),
    });
    setOpened(true);
  };

  const done = useCallback(
    (sent) => {
      setActive(null);
      binControls.start({
        rotate: [0, -4, 3, -1.5, 0],
        transition: { duration: 0.45 },
      });
      if (sent) {
        setToast('got it, thank you ♡');
        setTimeout(() => setToast(''), 3200);
      }
    },
    [binControls],
  );

  return (
    <>
      <div
        className="absolute z-[40] pointer-events-none [--s:2] md:[--s:3] [&_button]:pointer-events-auto"
        style={{
          right: `calc(16px - ${u(14)})`,
          bottom: `calc(16px - ${u(20)})`,
          width: u(100),
          height: u(160),
        }}
      >
        <motion.div
          className="relative w-full h-full"
          style={{ transformOrigin: '50% 87%' }}
          animate={binControls}
        >
          <span
            aria-hidden="true"
            className="absolute"
            style={{ left: u(32), top: u(32), fontSize: u(12), zIndex: 2 }}
          >
            <Sparkles />
          </span>
          <img
            src={`${DIR}/recycle-back.png`}
            alt=""
            className="pixelated absolute inset-0 w-full h-full pointer-events-none"
            style={{ zIndex: 1 }}
          />
          {CRUMPLES.map((c, i) => (
            <Crumple key={i} index={i} {...c} hidden={active?.index === i} onOpen={open} />
          ))}
          <img
            src={`${DIR}/recycle-front.png`}
            alt=""
            className="pixelated absolute inset-0 w-full h-full pointer-events-none"
            style={{ zIndex: 3 }}
          />
          {/*<img
            src={`${DIR}/pointer.png`}
            alt=""
            aria-hidden="true"
            className="absolute pixelated pointer-events-none"
            style={{ left: u(0), top: u(92), width: u(27), zIndex: 4 }}
            animate={{ y: [0, -8, 0], opacity: opened ? 0 : 1 }}
            transition={{
              y: { duration: 1.2, repeat: Infinity, ease: 'easeInOut' },
              opacity: { duration: 0.4 },
            }}
          />*/}
        </motion.div>
        <AnimatePresence>
          {toast && (
            <motion.p
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute right-full whitespace-nowrap text-[var(--accent)] italic font-bold"
              style={{ bottom: u(60), marginRight: 4 }}
            >
              {toast}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {active && <Note key={active.index} origin={active} onDone={done} />}
    </>
  );
}
