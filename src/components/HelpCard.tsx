import { motion } from 'framer-motion'
import { ChevronRight, Clock, Hand, Send, Star, type LucideIcon } from 'lucide-react'

import Modal, { ModalCloseButton } from './Modal'

type Tip = {
	icon: LucideIcon
	title: string
	text: string
	/** the main action, in Kakao yellow */
	primary?: boolean
}

const TIPS: Tip[] = [
	{ icon: Send, title: '한 번 탭', text: 'GIF를 누르면 바로 카카오톡 공유 창이 떠요.', primary: true },
	{ icon: Hand, title: '꾹 누르기', text: '브라우저 메뉴가 열려서 이미지를 저장하거나 다른 앱으로 공유할 수 있어요.' },
	{ icon: Star, title: '즐겨찾기', text: 'GIF 모서리의 별을 누르면 별 탭에 모여요. 최근 20개까지 남아요.' },
	{ icon: Clock, title: '최근 공유', text: '보낸 GIF는 시계 탭에 최근 10개까지 남아요.' },
]

interface HelpCardProps {
	onClose: () => void
	onOpenSettings: () => void
}

/** how the app works, opened from the sheet's ? button */
export default function HelpCard({ onClose, onOpenSettings }: HelpCardProps) {
	return (
		<Modal label="도움말" onClose={onClose} className="relative flex w-[min(400px,100%)] flex-col gap-5 p-6">
			<ModalCloseButton onClose={onClose} />

			<div className="flex flex-col gap-2 pr-10">
				<p className="mono m-0 w-fit rounded-full border border-(--border) bg-(--bg) px-[0.6rem] py-[0.3rem] text-[0.62rem] text-(--muted) shadow-(--sharp-shadow)">
					how to
				</p>
				<h2 className="m-0 font-(--heading-font) text-2xl font-normal tracking-[-0.02em]">이렇게 써요</h2>
			</div>

			<ol className="m-0 flex list-none flex-col gap-4 p-0">
				{TIPS.map(({ icon: Icon, title, text, primary }, index) => (
					<motion.li
						key={title}
						className="flex items-start gap-3"
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						transition={{ delay: 0.08 + index * 0.06, duration: 0.22, ease: 'easeOut' }}
					>
						<span
							className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
								primary ? 'bg-(--kakao) text-(--kakao-ink)' : 'bg-(--input-bg) text-(--ink)'
							}`}
							aria-hidden="true"
						>
							<Icon size={18} />
						</span>
						<div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
							<strong className="text-sm leading-tight">{title}</strong>
							<p className="m-0 text-sm leading-snug text-(--muted)">{text}</p>
						</div>
					</motion.li>
				))}
			</ol>

			<div className="flex flex-col gap-2">
				<button
					type="button"
					onClick={onOpenSettings}
					className="flex cursor-pointer items-center justify-between gap-2 rounded-2xl bg-(--input-bg) px-4 py-3 text-left text-xs leading-relaxed text-(--muted) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)"
				>
					<span>
						검색이 막히면 <b className="text-(--ink)">설정</b>에서 내 GIPHY API 키를 등록할 수 있어요.
					</span>
					<ChevronRight size={16} className="shrink-0 text-(--ink)" aria-hidden="true" />
				</button>
				<button
					type="button"
					onClick={onClose}
					autoFocus
					className="flex h-11 cursor-pointer items-center justify-center rounded-full bg-(--ink) text-sm font-semibold text-(--bg) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2"
				>
					알겠어요
				</button>
			</div>
		</Modal>
	)
}
