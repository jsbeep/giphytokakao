import { useEffect, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { X } from 'lucide-react'

interface ModalProps {
	/** the dialog's accessible name */
	label: string
	/** backdrop tap, Escape and the close buttons */
	onClose: () => void
	/** size and layout of the card; its look (corners, surface, border, shadow) is shared */
	className?: string
	children: ReactNode
}

/**
 * the card dialog Settings and Help share: dimmed, blurred backdrop and a card that springs in. Render it
 * inside AnimatePresence so it fades out too.
 */
export default function Modal({ label, onClose, className = '', children }: ModalProps) {
	useEffect(() => {
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				onClose()
			}
		}
		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [onClose])

	return (
		<motion.div
			className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-[5%] backdrop-blur-sm"
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: 0.18 }}
			onClick={onClose}
		>
			<motion.div
				role="dialog"
				aria-modal="true"
				aria-label={label}
				className={`rounded-3xl border border-(--border) bg-(--surface-strong) text-(--ink) shadow-(--box-shadow) ${className}`}
				initial={{ scale: 0.92, opacity: 0, y: 24 }}
				animate={{ scale: 1, opacity: 1, y: 0 }}
				exit={{ scale: 0.96, opacity: 0, y: 12, transition: { duration: 0.14, ease: 'easeIn' } }}
				transition={{ type: 'spring', stiffness: 420, damping: 30 }}
				onClick={(event) => event.stopPropagation()}
			>
				{children}
			</motion.div>
		</motion.div>
	)
}

/** the round X; by default pinned to the card's top-right corner, `position` overrides that (e.g. '' in a header row) */
export function ModalCloseButton({ onClose, position = 'absolute right-4 top-4' }: { onClose: () => void; position?: string }) {
	return (
		<button
			type="button"
			onClick={onClose}
			aria-label="닫기"
			className={`${position} grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-(--ink) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)`}
		>
			<X size={16} />
		</button>
	)
}
