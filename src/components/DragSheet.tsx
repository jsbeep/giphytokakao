import type { FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Clock, Star } from 'lucide-react'

import type { GifItem, ApiAlert, errorType } from '../types/types'
import { useGifGridInteraction } from '../hooks/useGifGridInteraction'
import { StateMessage } from './ErrorMeta'
import FloatingAlert from './FloatingAlert'
import GifPanel from './GifPanel'
import SheetSearchBar from './SheetSearchBar'
import SheetTabs, { type SheetTab } from './SheetTabs'

/** search/trending arrive up to 50 per request; the list shows this many at a time as it scrolls */
const RESULTS_PAGE_SIZE = 12

interface DragSheetProps {
	// sheet drag
	sheetRef: React.RefObject<HTMLElement | null>
	sheetOffset: number
	isDragging: boolean
	startDrag: (event: React.PointerEvent<HTMLElement>, origin: 'header' | 'grid') => void
	handlePointerMove: (event: React.PointerEvent<HTMLElement>) => void
	finishDrag: (event: React.PointerEvent<HTMLElement>) => void

	// search
	inputValue: string
	inputRef: React.RefObject<HTMLInputElement | null>
	activeQuery: string
	onInputChange: (value: string) => void
	onSubmit: (event: FormEvent<HTMLFormElement>) => void
	onClearInput: () => void
	onHomeClick: () => void

	// tabs
	activeTab: SheetTab
	onTabChange: (tab: SheetTab) => void

	// gif data
	gifs: GifItem[]
	recent: GifItem[]
	favorites: GifItem[]

	// actions
	onShareGif: (gif: GifItem) => void
	onAddRecent: (gif: GifItem) => void
	onToggleFavorite: (gif: GifItem) => void
	isFavorite: (id: string) => boolean
	onOpenHelp: () => void
	onOpenSettings: () => void

	// ui state
	isLoading: boolean
	apiAlert: ApiAlert | null
	error: errorType
}

export default function DragSheet({
	sheetRef,
	sheetOffset,
	isDragging,
	startDrag,
	handlePointerMove,
	finishDrag,
	inputValue,
	inputRef,
	activeQuery,
	onInputChange,
	onSubmit,
	onClearInput,
	onHomeClick,
	activeTab,
	onTabChange,
	gifs,
	recent,
	favorites,
	onShareGif,
	onAddRecent,
	onToggleFavorite,
	isFavorite,
	onOpenHelp,
	onOpenSettings,
	isLoading,
	error,
	apiAlert,
}: DragSheetProps) {
	const tabIndex = activeTab === 'recent' ? 0 : activeTab === 'favorites' ? 1 : 2

	const { sendState, hoveredGifId, onHoverGif, shareWithFeedback } = useGifGridInteraction({
		onShareGif,
		onAddRecent,
	})

	return (
		<motion.section
			ref={sheetRef}
			className={[
				// position / size: the visible area, from the top (bottom-0 could sit under an in-app browser's toolbar)
				'fixed inset-x-0 top-0 mx-auto',
				'w-[min(640px,100%)] max-w-[640px] h-(--app-height)',
				// visual
				'bg-(--sheet-bg) rounded-t-4xl',
				'shadow-(--box-shadow)',
				// layout
				'flex flex-col',
				// drag
				'touch-none cursor-grab',
				isDragging ? 'select-none' : '',
			].join(' ')}
			// first frame already at the bottom (95%, before the screen is measured): without initial={false} framer-motion
			// mounts it at y 0 – fully open – and then slides it down to where it should rest
			initial={false}
			animate={{ y: sheetOffset < 0 ? '95%' : sheetOffset }}
			transition={isDragging ? { duration: 0 } : { duration: 0.25, ease: 'easeInOut' }}
			onPointerMove={handlePointerMove}
			onPointerUp={finishDrag}
			onPointerCancel={finishDrag}
		>

			{apiAlert && <FloatingAlert apiAlert={apiAlert} />}

			{/* ── drag handle + search + tabs ───────────────────────────────────── */}
			<div
				className="flex flex-col gap-1.5 px-3 select-none [touch-action:pan-y]"
				onPointerDown={(e) => startDrag(e, 'header')}
			>
				<SheetSearchBar
					inputValue={inputValue}
					activeQuery={activeQuery}
					inputRef={inputRef}
					onInputChange={onInputChange}
					onSubmit={onSubmit}
					onClearInput={onClearInput}
					onHomeClick={onHomeClick}
					onHelpClick={onOpenHelp}
					onGoToResults={() => onTabChange('results')}
				/>
				<SheetTabs activeTab={activeTab} activeQuery={activeQuery} onTabChange={onTabChange} />
			</div>

			{/* ── sliding gif track ─────────────────────────────────────────────── */}
			<div className="relative flex-1 overflow-hidden">
				<motion.div
					className="flex w-[300%] h-full"
					initial={false}
					animate={{ x: `-${tabIndex * 33.333}%` }}
					transition={{ duration: 0.25, ease: 'easeInOut' }}
				>
					<GifPanel
						items={recent}
						emptyState={<StateMessage icon={Clock} title="아직 공유한 GIF가 없어요" message="GIF를 탭해서 공유하면 여기에 최근 10개가 남아요." />}
						sheetOffset={sheetOffset}
						isDragging={isDragging}
						sendState={sendState}
						hoveredGifId={hoveredGifId}
						onHoverGif={onHoverGif}
						onShare={(gif) => shareWithFeedback(gif)}
					/>

					<GifPanel
						items={favorites}
						emptyState={<StateMessage icon={Star} title="즐겨찾기가 비어 있어요" message="GIF 모서리의 별을 누르면 여기에 모여요." />}
						sheetOffset={sheetOffset}
						isDragging={isDragging}
						sendState={sendState}
						hoveredGifId={hoveredGifId}
						onHoverGif={onHoverGif}
						onShare={(gif) => shareWithFeedback(gif)}
						getAction={(gif) => ({
							label: '즐겨찾기 해제',
							icon: <Star size={16} fill="currentColor" />,
							active: true,
							onClick: () => onToggleFavorite(gif),
						})}
					/>

					<GifPanel
						items={gifs}
						pageSize={RESULTS_PAGE_SIZE}
						emptyState={null}
						error={error}
						sheetOffset={sheetOffset}
						isDragging={isDragging}
						sendState={sendState}
						hoveredGifId={hoveredGifId}
						onHoverGif={onHoverGif}
						onShare={(gif) => shareWithFeedback(gif, true)}
						getAction={(gif) => ({
							label: isFavorite(gif.id) ? '즐겨찾기 해제' : '즐겨찾기',
							icon: <Star size={16} fill={isFavorite(gif.id) ? 'currentColor' : 'none'} />,
							active: isFavorite(gif.id),
							onClick: () => onToggleFavorite(gif),
						})}
						onOpenSettings={onOpenSettings}
						footer={
							<a href="https://giphy.com" target="_blank" rel="noreferrer" aria-label="Powered by GIPHY">
								<img src="/powered-by-giphy.png" alt="Powered by GIPHY" width={140} height={30} className="block h-auto w-35" />
							</a>
						}
					/>
				</motion.div>
			</div>

			{isLoading && (
				<div
					role="status"
					aria-live="polite"
					className="absolute top-[134px] inset-0 bg-(--surface-soft) backdrop-blur-sm flex flex-col items-center pt-[25dvh]"
				>
					<motion.div
						className="relative h-14 w-14 rounded-full border-6 border-(--spinner-border) border-t-(--accent)"
						animate={{ rotate: 360 }}
						transition={{ duration: 0.6, ease: 'linear', repeat: Infinity }}
					/>
				</div>
			)}

		</motion.section>
	)
}
