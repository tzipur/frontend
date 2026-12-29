import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { useSearchParams } from 'react-router-dom';
import { notifyInfo } from '../Register/lib/notify';
import { useHomePage } from './hooks/useHomePage';
import HeroSection from './components/HeroSection';
import HomePageActions from './components/HomePageActions';
import Footer from '../../components/Footer';
import IosInstallBanner from '../../components/IosInstallBanner';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.15,
      delayChildren: 0.2,
    },
  },
};

export default function HomePage() {
  const { handleLogin, handleRegister, handleGuestLogin } = useHomePage();
  const [params, setParams] = useSearchParams();

  // ACC 2.6: after deleting the account the app opens here once with a toast.
  useEffect(() => {
    if (params.get('account_deleted') !== '1') return;
    notifyInfo('account.deleted');
    setParams(
      (current) => {
        current.delete('account_deleted');
        return current;
      },
      { replace: true },
    );
  }, [params, setParams]);

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-1 flex-col overflow-hidden bg-tzipur-cream"
    >
      <IosInstallBanner />
      <div className="flex-1 flex flex-col overflow-y-auto overflow-x-hidden custom-scrollbar">
        {/* min-h-0: on a short screen the hero logo gives up height first, so the guest link stays in view. */}
        <div className="flex flex-col flex-1 min-h-0 justify-around">
          <HeroSection />
          <HomePageActions onLogin={handleLogin} onRegister={handleRegister} onGuest={handleGuestLogin} />
        </div>
      </div>
      <Footer />
    </motion.div>
  );
}
