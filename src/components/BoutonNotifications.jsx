import React, { useEffect, useState } from "react";
import { activerNotifications, ecouterNotificationsPremierPlan } from "../utils/notifications";

const VAPID_KEY = "BObEpIaa54lTV4WW9t0AUAZvf7Q4a4EAfmPZHNkx8In76ZF8I5_goElSEEQoCwJqThnOmLLoa8SSg9FrEJ3H09A";

export default function BoutonNotifications({
  userId = null,
  restModeEnabled = true,
  isWithinWorkingHours = () => true,
}) {
  const [statut, setStatut] = useState(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "default"
  );
  const [chargement, setChargement] = useState(false);
  const [alerteLive, setAlerteLive] = useState(null);

  useEffect(() => {
    let unsubscribe = () => {};
    ecouterNotificationsPremierPlan((payload) => {
      if (restModeEnabled && !isWithinWorkingHours()) {
        return;
      }

      setAlerteLive({
        title: payload?.notification?.title || "BÂTIR+ PRO",
        body: payload?.notification?.body || "Nouvelle notification reçue."
      });
    }).then((unsub) => {
      unsubscribe = unsub;
    });

    return () => unsubscribe();
  }, [restModeEnabled, isWithinWorkingHours]);

  const handleClick = async () => {
    setChargement(true);
    const res = await activerNotifications({ vapidKey: VAPID_KEY, userId });
    setChargement(false);

    if (typeof window !== "undefined" && "Notification" in window) {
      setStatut(Notification.permission);
    }

    alert(res.message);
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={handleClick}
        disabled={chargement}
        className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
      >
        {chargement
          ? "Activation..."
          : statut === "granted"
          ? "Notifications activées"
          : "Activer les notifications"}
      </button>

      {alerteLive && (
        <div className="p-3 rounded-lg border border-slate-200 bg-white text-slate-900 text-sm shadow">
          <div className="font-semibold">{alerteLive.title}</div>
          <div className="text-slate-600">{alerteLive.body}</div>
        </div>
      )}
    </div>
  );
}