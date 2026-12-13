import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { Analytics } from "@vercel/analytics/react"
import { AnimatePresence, motion } from 'framer-motion'
import { House, Loader2, Settings } from 'lucide-react'
import DragSheet from './components/DragSheet'
import HelpCard from './components/HelpCard'
import RandomGifCard from './components/RandomGifCard'
import SettingsPage from './components/SettingsPage'
import { useBottomSheet } from './hooks/useBottomSheet'
import { useGiphy } from './hooks/useGiphy'
import { useGifStorage } from './hooks/useGifStorage'
import { useKakaoShare } from './hooks/useKakaoShare'
import { usePersonalApiKey } from './hooks/usePersonalApiKey'
import { useRandomGif, type RandomPick } from './hooks/useRandomGif'
import DiceButton from './components/DiceButton'
import GithubMark from './components/GithubMark'
import { heroActionClass } from './components/HeroActionButton'
import type { GifItem } from './types/types'
import { trackEvent } from './utils/analytics'
import { preloadImage } from './utils/giphy'

const GITHUB_URL = import.meta.env.VITE_GITHUB_URL

/** the small mono pills along the top of the hero */
const heroPillClass =
  'mono w-fit rounded-full border border-(--border) bg-(--surface) px-[0.65rem] py-[0.35rem] text-[0.68rem] text-(--muted)'

/** the GIF id a shared KakaoTalk link carries (?send=<id>), already percent-decoded by URLSearchParams */
const readSendId = () => new URLSearchParams(window.location.search).get('send')?.trim() || ''

function App() {
  const [inputValue, setInputValue] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const openSettings = (from: 'error' | 'header' | 'help') => {
    trackEvent('settings_open', { from })
    setShowSettings(true)
  }
  const { apiKey, saveApiKey, clearApiKey } = usePersonalApiKey()
  const [activeTab, setActiveTab] = useState<'recent' | 'favorites' | 'results'>(
    'results',
  )
  const inputRef = useRef<HTMLInputElement | null>(null)
  // came in through a shared link (?send=<id>): lasts until the URL moves on (Home, a search)
  const [isSharedVisit, setIsSharedVisit] = useState(() => Boolean(readSendId()))
  // a shared link opens with the sheet folded away, so its trending list waits until the sheet is pulled up:
  // opening the link then costs one GIPHY call (the GIF) instead of two
  const trendingPendingRef = useRef(isSharedVisit)
  const updateUrl = (query: string) => {
    setIsSharedVisit(false)
    // Home and searches load their own list
    trendingPendingRef.current = false
    const url = new URL(window.location.href)
    url.pathname = '/'
    url.search = query ? `?q=${encodeURIComponent(query)}` : ''
    window.history.replaceState({}, '', url)
  }

  const {
    gifs,
    activeQuery,
    isLoading,
    error,
    apiAlert,
    loadTrending,
    runSearch,
    loadGifById,
    fetchGifPool,
    setError,
  } = useGiphy({
    onUpdateUrl: updateUrl,
  })

  const loadPendingTrending = () => {
    if (trendingPendingRef.current) {
      trendingPendingRef.current = false
      void loadTrending(true)
    }
  }

  const {
    sheetOffset,
    isDragging,
    sheetRef,
    moveToMid,
    startDrag,
    handlePointerMove,
    finishDrag,
  } = useBottomSheet({
    onDragStart: () => {
      inputRef.current?.blur()
      loadPendingTrending()
    },
    // a shared link opens on its GIF, with the sheet folded away below
    initialLevel: isSharedVisit ? 'collapsed' : 'mid',
  })

  const { handleShare } = useKakaoShare({ onError: setError })
  const {
    recent,
    favorites,
    addRecent,
    toggleFavorite,
    isFavorite,
  } = useGifStorage()

  // dice: pops come from a stash of 50 GIFs in localStorage; holding it preloads the next one
  const randomGifs = useRandomGif(fetchGifPool)
  const [randomPick, setRandomPick] = useState<RandomPick | null>(null)

  const popRandomGif = async () => {
    setRandomPick(await randomGifs.take())
  }

  const shareRandomGif = (gif: GifItem) => {
    void handleShare(gif)
    addRecent(gif)
  }

  // a shared link pops its GIF in the dice's card over the home screen (gif null: that GIF is gone);
  // Home, or closing the card, leaves the link
  const [sharedCard, setSharedCard] = useState<{ gif: GifItem | null } | null>(null)

  const openSharedGif = async (gifId: string) => {
    const result = await loadGifById(gifId)
    if (result === null) {
      // key / quota / network problems show in the sheet instead
      return
    }
    const gif = result === 'GIF_NOT_FOUND' ? null : result
    if (gif) {
      await preloadImage(gif.previewUrl)
    }
    // the visitor may have gone home or searched while it loaded
    if (readSendId() === gifId) {
      setSharedCard({ gif })
    }
  }

  useEffect(() => {
    const initialQuery = new URLSearchParams(window.location.search).get('q')?.trim() || ''
    const sendId = readSendId()
    setInputValue(initialQuery)

    if (sendId) {
      trackEvent('share_open')
      void openSharedGif(sendId)
      return
    }

    if (initialQuery) {
      void runSearch(initialQuery)
      return
    }

    void loadTrending()
  }, [])

  const resetToHome = () => {
    setActiveTab('results')
    setSharedCard(null)
    setInputValue('')
    setShowHelp(false)
    updateUrl('')
    moveToMid()
    void loadTrending()
  }

  // after the key changes, redo whatever just failed (e.g. the default key ran out) with the new key
  const retryFailedRequest = () => {
    if (!error || error === 'NO_RESULT') {
      return
    }
    const sendId = readSendId()
    const query = new URLSearchParams(window.location.search).get('q')?.trim()
    if (sendId) {
      // only what actually failed: the GIF if its card never came, the list if the sheet was pulled up
      if (!sharedCard) {
        void openSharedGif(sendId)
      }
      if (!trendingPendingRef.current) {
        void loadTrending(true)
      }
      return
    }
    if (query) {
      void runSearch(query)
      return
    }
    void loadTrending()
  }

  const handleSaveApiKey = (key: string) => {
    saveApiKey(key)
    retryFailedRequest()
  }

  const handleClearApiKey = () => {
    clearApiKey()
    retryFailedRequest()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void runSearch(inputValue)
  }

  const heroLinkClass =
    `${heroActionClass} transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-105 hover:border-white/60 hover:bg-white/25 active:scale-95`

  return (
    <div className="box-border flex min-h-dvh flex-col items-center gap-8 pt-[2dvh] px-[5%]"
    // style={{
    // paddingTop: `${(1 - MID_OPEN_RATIO) * 10}vh`,
    // }}
    >
      <div className="fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute top-16 left-[-4rem] h-40 w-40 rounded-full bg-[rgba(20,16,8,0.09)] blur-3xl" />
        <div className="absolute right-[-3rem] top-[28vh] h-52 w-52 rounded-full bg-[rgba(20,16,8,0.08)] blur-3xl" />
      </div>

      <AnimatePresence>
        {showSettings && (
          <SettingsPage
            key="settings"
            apiKey={apiKey}
            onSaveApiKey={handleSaveApiKey}
            onClearApiKey={handleClearApiKey}
            onClose={() => setShowSettings(false)}
          />
        )}
        {showHelp && (
          <HelpCard
            key="help"
            onClose={() => setShowHelp(false)}
            onOpenSettings={() => {
              setShowHelp(false)
              openSettings('help')
            }}
          />
        )}
        {randomPick && (
          <RandomGifCard
            key="random-gif"
            gif={randomPick.gif}
            onClose={() => setRandomPick(null)}
            dice={{
              keyword: randomPick.keyword,
              isFavorite: isFavorite(randomPick.gif.id),
              onShare: () => shareRandomGif(randomPick.gif),
              onToggleFavorite: () => toggleFavorite(randomPick.gif),
              onRerollStart: randomGifs.prefetch,
              onReroll: popRandomGif,
            }}
          />
        )}
        {sharedCard && <RandomGifCard key="shared-gif" gif={sharedCard.gif} onClose={resetToHome} />}
      </AnimatePresence>
      <header className="flex w-[min(100%,560px)] h-dvh flex-col gap-4">
        <div className="flex flex-col gap-2">
          {/* top row, in the page's own flow: the sheet slides over it like over the rest of the background */}
          <div className="flex items-center justify-between gap-3">
            <p className={heroPillClass}>gif search / share</p>
            <button
              type="button"
              onClick={() => openSettings('header')}
              aria-label="설정"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-(--border) bg-(--surface) text-(--muted) transition-colors duration-200 hover:text-(--ink) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
            >
              <Settings size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 min-[521px]:grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="m-0 max-w-[8ch] font-(--heading-font) text-[clamp(3.1rem,16vw,5.9rem)] leading-[0.86] tracking-[-0.06em] text-balance text-(--ink)">
                {/* the title doubles as a Home button: some in-app browsers (KakaoTalk) can push the sheet off-screen */}
                <a
                  href="/"
                  onClick={(event) => {
                    event.preventDefault()
                    resetToHome()
                  }}
                >
                  Giphy<br />
                  <span className="inline-block italic -translate-y-[0.02em]">to</span><br />
                  <span className="text-(--kakao) text-shadow-md text-shadow-yellow-600/25">Kakao</span>
                </a>
              </h1>
              <p className="mono w-fit text-[0.72rem] text-(--muted) opacity-[0.82]">Old / Sick</p>
              <p className="max-w-[26ch] text-[0.92rem] text-transparent opacity-85">
                GIF를 검색해서 탭 한 번으로 카카오톡에 공유하세요.
              </p>
            </div>
            {isSharedVisit ? (
              // where the shared GIF's card will pop: a spinner while it loads. If the load fails (key / quota /
              // network, shown in the sheet) the card never comes, so a Home button takes its place: some in-app
              // browsers push the folded sheet off-screen
              <div className="pointer-events-none fixed inset-0 grid place-items-center">
                {sharedCard ? null : error ? (
                  <motion.button
                    type="button"
                    onClick={resetToHome}
                    aria-label="홈으로"
                    className="pointer-events-auto grid h-16 w-16 cursor-pointer place-items-center rounded-full border border-(--border-strong) bg-[linear-gradient(135deg,rgba(255,255,255,0.78),rgba(255,255,255,0.22))] text-(--ink) shadow-md backdrop-blur-md"
                    whileTap={{ scale: 0.92 }}
                  >
                    <House size={28} />
                  </motion.button>
                ) : (
                  <div
                    role="status"
                    aria-label="공유받은 GIF 불러오는 중"
                    className="grid h-16 w-16 place-items-center rounded-full border border-(--border-strong) bg-[linear-gradient(135deg,rgba(255,255,255,0.78),rgba(255,255,255,0.22))] text-(--ink) shadow-md backdrop-blur-md"
                  >
                    <Loader2 size={28} className="animate-spin" />
                  </div>
                )}
              </div>
            ) : (
              <div className="flex relative flex-col justify-center items-center pt-[10dvh]">
                {GITHUB_URL && (
                  <a
                    className={`${heroLinkClass} absolute bottom-10 h-8! w-8! no-select`}
                    href={GITHUB_URL}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Github"
                  >
                    <GithubMark size="90%" />
                  </a>
                )}
                <DiceButton onChargeStart={randomGifs.prefetch} onPop={popRandomGif} />
              </div>
            )}
          </div>
        </div>
        <div className="h-[15dvh]" />
      </header>

      <main className="w-full flex-1">
        <DragSheet
          sheetRef={sheetRef}
          sheetOffset={sheetOffset}
          isDragging={isDragging}
          startDrag={startDrag}
          handlePointerMove={handlePointerMove}
          finishDrag={finishDrag}

          inputValue={inputValue}
          inputRef={inputRef}
          activeQuery={activeQuery}
          onInputChange={setInputValue}
          onSubmit={handleSubmit}
          onClearInput={() => { setInputValue(''); inputRef.current?.focus({ preventScroll: true }) }}
          onHomeClick={resetToHome}

          activeTab={activeTab}
          onTabChange={setActiveTab}

          gifs={gifs}
          recent={recent}
          favorites={favorites}

          onShareGif={handleShare}
          onAddRecent={addRecent}
          onToggleFavorite={toggleFavorite}
          isFavorite={isFavorite}
          onOpenHelp={() => setShowHelp(true)}
          // only the key/quota messages in the sheet open Settings from here
          onOpenSettings={() => openSettings('error')}

          isLoading={isLoading}
          apiAlert={apiAlert}
          error={error}
        />
      </main>
      <Analytics />
    </div>
  )
}

export default App
