import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../../hooks/useAuth';
import { useFamilyChildren, useGenerateStory } from '../../../api';
import { deviceStore } from '../../../lib/deviceStore';
import { useTurnstile } from '../../../lib/turnstile';
import { useCooldown } from '../../Register/hooks/useCooldown';
import { ensureSession } from '../../Register/lib/authFlow';
import type { AnyErrorId } from '../../Register/lib/errors';
import { notifyError } from '../../Register/lib/notify';
import type { ValidationAlert } from '../components/SafetyAlertModal';

/** Toasts that come with a נסו שוב button. */
const RETRYABLE = new Set<AnyErrorId>(['E01', 'E02']);

export function useCreation() {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    const { isLoggedIn, userId } = useAuth();

    // KIDS 4.1: the family's children for the child picker. A failure leaves the picker out.
    const { data: family } = useFamilyChildren(isLoggedIn && !!userId);
    const children = (family?.children ?? []).map((child) => ({ id: child.child_user_id, nickname: child.child_nickname }));

    const [selectedTrack, setSelectedTrack] = useState<string | null>(null);
    const [freeText, setFreeText] = useState('');
    // A shelf's banner (06) and the end page's new story open Create with their child chosen.
    const [selectedChild, setSelectedChild] = useState<string>(() => {
        const childId: unknown = location.state?.childId;
        return typeof childId === 'string' ? childId : '';
    });

    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const [isChildDropdownOpen, setIsChildDropdownOpen] = useState(false);
    const childDropdownRef = useRef<HTMLDivElement>(null);

    const [safetyAlertData, setSafetyAlertData] = useState<ValidationAlert | null>(null);

    const generateMutation = useGenerateStory();

    const { containerRef: turnstileRef, getToken } = useTurnstile();
    const [isStartingSession, setIsStartingSession] = useState(false);
    const { coolingDown, start: startCooldown } = useCooldown();

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
            if (childDropdownRef.current && !childDropdownRef.current.contains(event.target as Node)) {
                setIsChildDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleCreate = async () => {
        if (isStartingSession || coolingDown) return;
        if ('Notification' in window && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
            try {
                await Notification.requestPermission();
            } catch (e) {
                console.warn("Notification permission error", e);
            }
        }

        // A visitor with no session gets an anonymous one first, with a
        // CAPTCHA (GEN 2.2 step 1, REG 4.1). A registered parent always has one.
        if (!isLoggedIn) {
            setIsStartingSession(true);
            const error = await ensureSession(getToken);
            setIsStartingSession(false);
            if (error) {
                if (error === 'E03') startCooldown();
                notifyError(error, { retry: RETRYABLE.has(error) ? () => void handleCreate() : undefined });
                return;
            }
        }

        const payload = {
            user_id: userId || null,
            story_brief: {
                selected_tags: selectedTrack ? [selectedTrack] : [],
                incident_description: freeText || null,
                created_for: selectedChild || null,
            }
        };

        generateMutation.mutate(payload, {
            onSuccess: (data) => {
                // A safety block never lands here: the server answers it as an
                // error, handled in onError below.
                // No parent signed in: the session is the anonymous one from
                // ensureSession, so the id the server made is a guest's, with or
                // without guest mode. Only signing in or registering marks a
                // parent (markSignedIn); a guest marked as one would be offered
                // parent-only actions that answer 403, like Save (LIB 4.2).
                if (!userId && data.user.user_id) {
                    const guestId = data.user.user_id;
                    deviceStore.local.set('user_id', guestId);
                    deviceStore.session.set('guest_mode', 'true');
                    deviceStore.session.set('guest_user_id', guestId);
                    window.dispatchEvent(new Event('auth_changed'));
                }

                const story = data.story;
                navigate(`/preview/${story.story_id}`, { state: { story } });

                if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState === 'hidden') {
                    const notif = new Notification(t('creation.loader.notificationBody') || t('creation.loader.notification'));
                    notif.onclick = () => {
                        window.focus();
                        notif.close();
                    };
                }
            },
            onError: (err: any) => {
                console.error("Story generation failed", err);
                const errorData = err?.response?.data;
                if (errorData?.status === 'blocked' && errorData?.safety_alert) {
                    setSafetyAlertData(errorData.validation);
                }
            }
        });
    };

    return {
        state: {
            isLoggedIn,
            children,
            selectedTrack,
            freeText,
            selectedChild,
            isDropdownOpen,
            isChildDropdownOpen,
            isPending: generateMutation.isPending,
            /** The anonymous sign-in runs, or E-03 holds the button. */
            isBlocked: isStartingSession || coolingDown,
            safetyAlertData
        },
        refs: {
            dropdownRef,
            childDropdownRef,
            turnstileRef
        },
        actions: {
            t,
            setSelectedTrack,
            setFreeText,
            setSelectedChild,
            setIsDropdownOpen,
            setIsChildDropdownOpen,
            handleCreate,
            setSafetyAlertData
        }
    };
}
