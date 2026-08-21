"use client";

import { useState } from "react";
import { useStore, useCurrentUser, requestNotificationPermission } from "@/lib/store";
import { setNotificationPref } from "@/lib/actions";
import { Avatar } from "@/components/avatar";
import { Button, Card } from "@/components/ui";
import { PageHeader } from "@/components/nav";
import type { NotificationEventType } from "@/lib/types";

const PREF_LABELS: Array<{ id: NotificationEventType; label: string; desc: string }> = [
  { id: "expense_added", label: "Masraf eklendi", desc: "Grubuna yeni masraf eklendiğinde" },
  { id: "expense_updated", label: "Masraf düzenlendi", desc: "Mevcut masraf değiştirildiğinde" },
  { id: "expense_deleted", label: "Masraf silindi/geri alındı", desc: "Masraf silindiğinde veya geri yüklendiğinde" },
  { id: "settlement", label: "Ödeme kaydı", desc: "Hesaplaşma kaydedildiğinde" },
  { id: "invite", label: "Davetler", desc: "Gruba davet bağlantısı oluşturulduğunda" },
  { id: "comment", label: "Yorumlar", desc: "Masrafa yorum yapıldığında" },
];

function formatSyncTime(ts: number | null): string {
  if (!ts) return "hiç";
  const diff = Date.now() - ts;
  if (diff < 60_000) return "az önce";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} dk önce`;
  return new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
}

export default function AccountPage() {
  const { db, mutate, pushToast, cloud } = useStore();
  const me = db.currentUserId!;
  const currentUser = useCurrentUser();
  const [notifPermission, setNotifPermission] = useState<string>(
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "unsupported",
  );
  const myPrefs = db.notificationPrefs[me];

  const enableNotifications = async () => {
    const result = await requestNotificationPermission();
    setNotifPermission(result);
    if (result === "granted") pushToast("Bildirimler açıldı 🔔");
  };

  const statusLabel =
    cloud.status === "syncing"
      ? "Senkronize ediliyor…"
      : cloud.status === "offline"
        ? "Çevrimdışı — değişiklikler bekliyor"
        : cloud.status === "error"
          ? "Bağlantı hatası"
          : `Son senkron: ${formatSyncTime(cloud.lastSyncAt)}`;

  return (
    <>
      <PageHeader title="Hesabım" />
      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        <Card className="p-4 flex items-center gap-3">
          <Avatar user={currentUser ?? null} size="lg" />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-lg truncate">{currentUser?.name}</p>
            {currentUser?.email && (
              <p className="text-sm text-zinc-400 truncate">{currentUser.email}</p>
            )}
          </div>
        </Card>

        <div>
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2 px-1">
            Bulut Senkronizasyonu
          </p>
          <Card className="p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  cloud.status === "syncing"
                    ? "bg-amber-500 animate-pulse"
                    : cloud.status === "idle"
                      ? "bg-emerald-500"
                      : "bg-red-500"
                }`}
              />
              <p className="text-sm font-medium flex-1">{statusLabel}</p>
            </div>
            {!cloud.enabled && (
              <p className="text-xs text-zinc-400">
                Bulut yapılandırması eksik — veriler sadece bu cihazda tutuluyor.
              </p>
            )}
            {cloud.enabled && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="secondary"
                  disabled={cloud.status === "syncing"}
                  onClick={async () => {
                    const r = await cloud.pullNow();
                    pushToast(r.ok ? "Buluttan çekildi ☁️⬇️" : r.error ?? "Hata");
                  }}
                >
                  ⬇️ Şimdi Çek
                </Button>
                <Button
                  variant="secondary"
                  disabled={cloud.status === "syncing"}
                  onClick={async () => {
                    const r = await cloud.pushNow();
                    pushToast(r.ok ? "Buluta gönderildi ☁️⬆️" : r.error ?? "Hata");
                  }}
                >
                  ⬆️ Şimdi Gönder
                </Button>
                <Button
                  variant="danger"
                  className="col-span-2"
                  onClick={() => {
                    if (confirm("Çıkış yapılsın mı? Yerel önbellek temizlenecek.")) {
                      cloud.signOut();
                    }
                  }}
                >
                  Çıkış Yap
                </Button>
              </div>
            )}
            <p className="text-[11px] text-zinc-400">
              Değişiklikler otomatik olarak buluta gönderilir; tüm cihazlarında aynı verilere
              erişirsin.
            </p>
          </Card>
        </div>

        <div>
          <p className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2 px-1">
            Bildirim Tercihleri
          </p>
          <Card className="divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
            {PREF_LABELS.map((pref) => {
              const enabled = myPrefs?.[pref.id] ?? true;
              return (
                <div key={pref.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{pref.label}</p>
                    <p className="text-[11px] text-zinc-400">{pref.desc}</p>
                  </div>
                  <button
                    onClick={() =>
                      mutate((d) => setNotificationPref(d, me, pref.id, !enabled))
                    }
                    className={`w-12 h-7 rounded-full transition-colors relative shrink-0 ${
                      enabled ? "bg-emerald-600" : "bg-zinc-300 dark:bg-zinc-700"
                    }`}
                    aria-label={`${pref.label} bildirimi`}
                  >
                    <span
                      className={`absolute top-0.5 w-6 h-6 rounded-full bg-white shadow transition-all ${
                        enabled ? "left-[22px]" : "left-0.5"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </Card>
          {notifPermission !== "granted" && (
            <Button variant="secondary" className="w-full mt-2" onClick={enableNotifications}>
              {notifPermission === "denied"
                ? "Tarayıcı bildirimleri kapalı — ayarlardan izin ver"
                : "🔔 Tarayıcı Bildirimlerini Aç"}
            </Button>
          )}
          <p className="mt-1.5 text-[11px] text-zinc-400 px-1">
            Bildirimler uygulama açıkken gösterilir.
          </p>
        </div>

        <p className="text-center text-[11px] text-zinc-400 pt-2">
          Free Splitwise · Ücretsiz masraf paylaşma uygulaması
          <br />
          Verilerin bulutta saklanır ve cihazların arasında senkronize edilir.
        </p>
      </main>
    </>
  );
}
