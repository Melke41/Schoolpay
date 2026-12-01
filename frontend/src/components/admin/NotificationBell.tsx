import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getUnreadCount, getNotifications, markAllAsRead, markAsRead } from '../../api/notifications';

export const NotificationBell = () => {
  const [isOpen, setIsOpen] = useState(false);
  const queryClient = useQueryClient();

  // Poll unread count every 30 seconds
  const { data: countData } = useQuery({
    queryKey: ['notification-count'],
    queryFn: getUnreadCount,
    refetchInterval: 30000,
  });

  const unreadCount = countData?.data?.data ?? 0;

  const { data: notificationsData, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: getNotifications,
    enabled: isOpen, // only fetch when panel is open
  });

  const markAllMutation = useMutation({
    mutationFn: markAllAsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ 
        queryKey: ['notification-count'] 
      });
      queryClient.invalidateQueries({ 
        queryKey: ['notifications'] 
      });
    }
  });

  const markOneMutation = useMutation({
    mutationFn: (id: number) => markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['notification-count']
      });
      queryClient.invalidateQueries({
        queryKey: ['notifications']
      });
    }
  });

  const notifications = notificationsData?.data?.data ?? [];

  const getIcon = (type: string) => {
    switch (type) {
      case 'PAYMENT_RECEIVED': return '💳';
      case 'REMINDER_SENT': return '📢';
      case 'STUDENT_ADDED': return '👤';
      case 'FEE_CONFIGURED': return '💰';
      case 'SUBSCRIPTION_EXPIRING': return '⚠️';
      default: return '🔔';
    }
  };

  return (
    <div className="relative">
      {/* Bell button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-[#4B4B53] hover:text-[#15151B] hover:bg-[#F4F6F8] rounded-lg transition-[background-color,color,transform] duration-150 ease-out enabled:active:scale-[0.96] motion-reduce:transform-none cursor-pointer"
        aria-label="Notifications"
      >
        <span className="text-lg">🔔</span>
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[24px] h-6 px-1.5 bg-[#C2410C] text-white text-[18px] md:text-[16px] rounded-full flex items-center justify-center font-semibold shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel */}
      {isOpen && (
        <>
          {/* Backdrop */}
          <div 
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          
          {/* Panel */}
          <div
            className="absolute right-0 top-12 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-[#E1E7EC] z-50 max-h-96 overflow-y-auto overscroll-contain origin-top-right motion-reduce:transform-none"
            style={{ animation: 'modal-scale-in 180ms cubic-bezier(0.23, 1, 0.32, 1)', transformOrigin: 'top right' }}
          >
            {/* Header */}
            <div className="flex justify-between items-center px-4 py-3 border-b border-[#E1E7EC] sticky top-0 bg-white z-10">
              <h3 className="font-semibold text-[#15151B] text-[18px] md:text-[16px]">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => markAllMutation.mutate()}
                  disabled={markAllMutation.isPending}
                  className="text-[18px] md:text-[16px] text-[#46319B] hover:text-[#2A1B66] font-medium cursor-pointer disabled:opacity-50"
                >
                  Mark all read
                </button>
              )}
            </div>

            {/* Notification list */}
            {isLoading ? (
              <div className="p-6 text-center text-[#4B4B53] text-[18px] md:text-[16px]">
                Loading...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-2xl mb-2">🔔</p>
                <p className="text-[#4B4B53] text-[18px] md:text-[16px]">
                  No notifications yet
                </p>
              </div>
            ) : (
              <div className="divide-y divide-gray-50">
                {notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`px-4 py-3 hover:bg-[#F4F6F8] transition-colors cursor-pointer ${
                      !notification.isRead 
                        ? 'bg-[#F3F2F9]' 
                        : 'bg-white'
                    }`}
                    onClick={() => {
                      if (!notification.isRead) {
                        markOneMutation.mutate(notification.id);
                      }
                    }}
                  >
                    <div className="flex gap-3 items-start">
                      <span className="text-lg flex-shrink-0 mt-0.5">
                        {getIcon(notification.type)}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[18px] md:text-[16px] font-medium text-[#15151B] truncate">
                          {notification.title}
                        </p>
                        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-0.5 line-clamp-2">
                          {notification.message}
                        </p>
                        <p className="text-[18px] md:text-[16px] text-[#4B4B53] mt-1">
                          {notification.timeAgo}
                        </p>
                      </div>
                      {!notification.isRead && (
                        <div className="w-2 h-2 bg-[#46319B] rounded-full flex-shrink-0 mt-1.5" />
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationBell;
