import React, { useEffect, useState } from "react";
import {
  activerNotifications,
  desactiverNotifications,
  ecouterNotificationsPremierPlan,
} from "../utils/notifications";
import { useTranslation } from "../i18n/useTranslation";

const VAPID_KEY = "BObEpIaa54lTV4WW9t0AUAZvf7Q4a4EAfmPZHNkx8In76ZF8I5_goElSEEQoCwJqThnOmLLoa8SSg9FrEJ3H09A";

export default function BoutonNotifications({
  userId = null,
  restModeEnabled = true,
  isWithinWorkingHours = () => true,
  notifTabs = {},
  onNotify,
}) {
  const { t } = useTranslation();
  const [statut, setStatut] = useState(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );
  const [chargement, setChargement] = useState(false);
  const [alerteLive, setAlerteLive] = useState(null);
  const [pushState, setPushState] = useState(() => ({
    userId,
    enabled: typeof window !== "undefined"
      && Boolean(userId)
      && "Notification" in window
      && Notification.permission === "granted"
      && window.localStorage.getItem(`btp:fcm-enabled:${userId}`) === "true",
  }));
  const notificationsActives = pushState.userId === userId
    ? pushState.enabled
    : typeof window !== "undefined"
      && Boolean(userId)
      && "Notification" in window
      && Notification.permission === "granted"
      && window.localStorage.getItem(`btp:fcm-enabled:${userId}`) === "true";

  useEffect(() => {
    if (!notificationsActives || !userId) return;

    activerNotifications({ vapidKey: VAPID_KEY, userId })
      .then(result => {
        if (!result.ok) {
          console.error("Erreur de synchronisation du token push :", result.message);
        }
      })
      .catch(error => {
        console.error("Erreur de synchronisation du token push :", error);
      });
  }, [notificationsActives, userId]);

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    ecouterNotificationsPremierPlan((payload) => {
      if (restModeEnabled && !isWithinWorkingHours()) {
        return;
      }
      const tabName = payload?.data?.tabName;
      if (tabName && notifTabs[tabName] === false) return;

      setAlerteLive({
        title: payload?.notification?.title || payload?.data?.title || "BÂTIR+ PRO",
        body: payload?.notification?.body || payload?.data?.body || t('notifications.received')
      });
    }).then((unsub) => {
      if (active) {
        unsubscribe = unsub;
      } else {
        unsub();
      }
    }).catch(error => {
      console.error("Erreur d'écoute des notifications au premier plan :", error);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [restModeEnabled, isWithinWorkingHours, notifTabs, t]);

  const handleClick = async () => {
    setChargement(true);
    try {
      const res = notificationsActives
        ? await desactiverNotifications({ vapidKey: VAPID_KEY, userId })
        : await activerNotifications({ vapidKey: VAPID_KEY, userId });

      const enabled = !notificationsActives;
      if (res.ok) {
        setPushState({ userId, enabled });
        window.localStorage.setItem(`btp:fcm-enabled:${userId}`, String(enabled));
      } else {
        console.error("Erreur de configuration des notifications push :", res.message);
      }
      onNotify?.(
        res.ok
          ? t(enabled ? 'notifications.activated' : 'notifications.deactivated')
          : t('notifications.unavailable'),
        res.ok ? 'success' : 'error'
      );
    } catch (error) {
      console.error("Erreur de configuration des notifications push :", error);
      onNotify?.(t('notifications.unavailable'), 'error');
    } finally {
      setChargement(false);
      if (typeof window !== "undefined" && "Notification" in window) {
        setStatut(Notification.permission);
      }
    }
  };

  return (
    <div className="flex flex-row flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={chargement}
        className="w-fit rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
      >
        {chargement
          ? t('notifications.updating')
          : notificationsActives
          ? t('notifications.deactivate')
          : statut === "granted"
            ? t('notifications.activateDevice')
            : t('notifications.activate')}
      </button>

      {alerteLive && (
        <div className="basis-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-900 shadow-sm">
          <div className="truncate font-semibold">{alerteLive.title}</div>
          <div className="line-clamp-2 text-slate-600">{alerteLive.body}</div>
        </div>
      )}
    </div>
  );
}