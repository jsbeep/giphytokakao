import type { FormEvent } from 'react'
import { motion } from 'framer-motion'

import { useFocusWithoutScroll } from '../hooks/useFocusWithoutScroll'
import { ArrowRight, CircleX, HelpCircle, House, Search } from 'lucide-react'

interface SheetSearchBarProps {
	inputValue: string
	/** the search the results tab shows; empty on the home screen (trending) */
	activeQuery: string
	inputRef: React.RefObject<HTMLInputElement | null>
	onInputChange: (value: string) => void
	onSubmit: (event: FormEvent<HTMLFormElement>) => void
	onClearInput: () => void
	onHomeClick: () => void
	onHelpClick: () => void
	onGoToResults: () => void
}

/** drag handle pill + GIPHY search input/submit row */
export default function SheetSearchBar({
	inputValue,
	activeQuery,
	inputRef,
	onInputChange,
	onSubmit,
	onClearInput,
	onHomeClick,
	onHelpClick,
	onGoToResults,
}: SheetSearchBarProps) {
	// the round button: back home while showing a search (input untouched or emptied), search again once the text
	// differs from it, and help when already home with nothing typed
	const typed = inputValue.trim()
	const buttonMode = activeQuery && (!typed || typed === activeQuery) ? 'home' : typed ? 'results' : 'help'
	const buttonLabel = { results: '검색 결과 보기', home: '홈으로 이동', help: '도움말' }[buttonMode]

	const focusWithoutScroll = useFocusWithoutScroll<HTMLInputElement>()

	return (
		<>
			{/* handle pill */}
			<div className="w-[54px] h-1 bg-black/20 rounded-full mx-auto mt-[18px] mb-[14px] [touch-action:none]" />

			{/* search row */}
			<form className="flex h-11 gap-2 items-center justify-center" onSubmit={onSubmit}>
				<div className="relative flex items-center h-11 flex-1 min-w-0 rounded-full px-3 bg-(--input-bg) gap-2">
					<Search size={20} className="shrink-0 text-(--muted)" />
					<input
						ref={inputRef}
						{...focusWithoutScroll}
						type="search"
						value={inputValue}
						placeholder="GIPHY 검색"
						aria-label="GIPHY 검색"
						onChange={(e) => onInputChange(e.target.value)}
						className="w-full text-(--ink) text-[17px] border-none outline-none  font-(--body-font) py-3"
					/>
					<motion.button
						type="button"
						aria-label="검색어 지우기"
						tabIndex={inputValue ? 0 : -1}
						className="flex shrink-0 items-center justify-center border-none bg-transparent p-0 cursor-pointer"
						style={{ WebkitTapHighlightColor: 'transparent', pointerEvents: inputValue ? 'auto' : 'none' }}
						animate={{ opacity: inputValue ? 1 : 0 }}
						transition={{ duration: 0.2 }}
						// keep focus on the input so tapping X never blurs it and re-focuses (which scrolls the page)
						onPointerDown={(e) => e.preventDefault()}
						onClick={onClearInput}
					>
						<CircleX size={20} className="text-(--muted)" />
					</motion.button>
				</div>

				<div>
					<button
						type="submit"
						aria-label={buttonLabel}
						className="flex items-center justify-center shrink-0 h-10 w-10 rounded-full bg-(--secondary) text-white self-stretch cursor-pointer border-none"
						onClick={(e) => {
							if (buttonMode === 'results') {
								onGoToResults()
								return
							}
							e.preventDefault()
							if (buttonMode === 'home') {
								onHomeClick()
							} else {
								onHelpClick()
							}
						}}
					>
						{buttonMode === 'results' ? <ArrowRight size={21} /> : buttonMode === 'home' ? <House size={21} /> : <HelpCircle size={21} />}
					</button>
				</div>
			</form>
		</>
	)
}
