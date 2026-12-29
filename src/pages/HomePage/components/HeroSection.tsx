import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import Logo from '../../../components/Logo';

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: 'easeOut' as const },
  },
};

export default function HeroSection() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col justify-start items-center w-full px-4 sm:px-6 text-center pb-[clamp(0.25rem,1dvh,1rem)] pt-[clamp(0.25rem,2dvh,3rem)] min-h-0 shrink">
      {/* Title */}
      <motion.h1
        variants={itemVariants}
        className="text-[clamp(2.5rem,8.5dvh,6rem)] font-black mb-[clamp(0.25rem,1.5dvh,1.5rem)] text-tzipur-sky tracking-tight drop-shadow-sm leading-[1.1] shrink-0"
      >
        {t('welcome.landing.title')}
      </motion.h1>

      {/* Logo / Lottie placeholder. Sized by the screen's height, and the first to shrink on a short one (SIGN 3.2). */}
      <motion.div
        variants={itemVariants}
        animate={{ y: [0, -8, 0] }}
        transition={{ y: { duration: 3, repeat: Infinity, ease: 'easeInOut' } }}
        className="w-[clamp(4.5rem,22dvh,16rem)] h-[clamp(4.5rem,22dvh,16rem)] min-h-14 mb-[clamp(0.5rem,2.5dvh,2.5rem)] flex items-center justify-center shrink drop-shadow-xl"
      >
        <Logo alt="Tzipur Logo" className="w-full h-full object-contain" fetchPriority="high" loading="eager" decoding="async" />
      </motion.div>

      {/* Subtitle */}
      <motion.p
        variants={itemVariants}
        className="text-[clamp(1.1rem,3dvh,1.875rem)] text-tzipur-brown/80 mb-[clamp(0.5rem,2dvh,3rem)] max-w-[450px] leading-[1.3] sm:leading-[1.5] font-medium whitespace-pre-line px-2 sm:px-4 mx-auto shrink-0"
      >
        {t('welcome.landing.subtitle')}
      </motion.p>
    </div>
  );
}
