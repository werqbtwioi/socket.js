// socket.js - УЛУЧШЕННЫЙ SOCKET.IO КЛИЕНТ ДЛЯ MXM
console.log('🔌 Загрузка Socket.io клиента...');

// Глобальная переменная для сокета
window.socket = null;
let reconnectAttempts = 0;
const MAX_RECONNECTS = 10;
const RECONNECT_DELAY = 2000;
let isManualDisconnect = false;

// Инициализация подключения
function initializeSocket() {
    console.log('🌐 Инициализация WebSocket подключения...');
    
    if (isManualDisconnect) {
        console.log('⚠️ Ручное отключение, не переподключаемся');
        return null;
    }
    
    if (window.socket && window.socket.connected) {
        console.log('✅ WebSocket уже подключен');
        return window.socket;
    }
    
    try {
        console.log('🔗 Подключение к серверу...');
        
        // Создаем подключение
        window.socket = io('http://localhost:3000', {
            transports: ['websocket', 'polling'],
            reconnection: true,
            reconnectionAttempts: MAX_RECONNECTS,
            reconnectionDelay: RECONNECT_DELAY,
            reconnectionDelayMax: 5000,
            timeout: 10000,
            forceNew: false,
            multiplex: true,
            auth: {
                userId: window.currentUser?.id,
                username: window.currentUser?.username
            }
        });
        
        setupSocketListeners();
        
        console.log('🔄 WebSocket клиент создан');
        return window.socket;
        
    } catch (error) {
        console.error('❌ Ошибка инициализации WebSocket:', error);
        showNotification('Не удалось подключиться к серверу', 'error');
        return null;
    }
}

// Настройка обработчиков событий WebSocket
function setupSocketListeners() {
    if (!window.socket) return;
    
    console.log('🎧 Настройка обработчиков WebSocket...');
    
    // При успешном подключении
    window.socket.on('connect', () => {
        console.log('✅ WebSocket подключен! ID:', window.socket.id.substring(0, 8));
        reconnectAttempts = 0;
        
        showNotification('Подключено к серверу MXM', 'success');
        
        // Отправляем информацию о пользователе
        if (window.currentUser) {
            setTimeout(() => {
                window.socket.emit('user_update', {
                    id: window.currentUser.id,
                    username: window.currentUser.username,
                    avatar: window.currentUser.avatar,
                    online: true
                });
                console.log('👤 Информация о пользователе отправлена');
            }, 500);
        }
    });
    
    // Приветственное сообщение от сервера
    window.socket.on('connected', (data) => {
        console.log('👋 Сервер приветствует:', data.message);
        console.log('🕒 Время сервера:', data.timestamp);
    });
    
    // Новое сообщение от другого пользователя
    window.socket.on('new_message', (message) => {
        console.log('📩 Новое сообщение от сервера:', message.senderName, message.text?.substring(0, 30));
        
        // Если сообщение для текущего контекста
        if (window.currentContext && message.contextId === window.currentContext.id) {
            // Показываем сообщение
            if (typeof displayMessage === 'function') {
                displayMessage(message, message.sender === window.currentUser?.id);
                scrollToBottom();
            }
        }
        
        // Обновляем счетчик непрочитанных
        if (window.contexts) {
            const context = window.contexts.find(c => c.id === message.contextId);
            if (context && context.id !== window.currentContext?.id) {
                context.unread = (context.unread || 0) + 1;
                if (typeof updateContextList === 'function') {
                    updateContextList();
                }
                
                // Показываем уведомление
                if (message.senderName !== window.currentUser?.username) {
                    showNotification(`${message.senderName}: ${message.text?.substring(0, 50) || 'Новое сообщение'}`, 'info');
                }
            }
        }
    });
    
    // Новый контекст создан
    window.socket.on('context_created', (context) => {
        console.log('➕ Новый контекст создан на сервере:', context.name);
        
        if (window.contexts && !window.contexts.find(c => c.id === context.id)) {
            window.contexts.push(context);
            if (typeof updateContextList === 'function') {
                updateContextList();
            }
            showNotification(`Создан контекст "${context.name}"`, 'info');
        }
    });
    
    // Пользователь онлайн
    window.socket.on('user_online', (user) => {
        console.log('🟢 Пользователь онлайн:', user.userName);
        showNotification(`${user.userName} сейчас онлайн`, 'info');
    });
    
    // Пользователь офлайн
    window.socket.on('user_offline', (user) => {
        console.log('🔴 Пользователь офлайн:', user.userName);
        showNotification(`${user.userName} вышел из сети`, 'warning');
    });
    
    // Пользователь печатает
    window.socket.on('user_typing', (data) => {
        if (window.currentContext && data.contextId === window.currentContext.id) {
            console.log('✍️ Пользователь печатает:', data.userName);
            // Можно добавить индикатор печатания
            showTypingIndicator(data.userName);
        }
    });
    
    // Пользователь перестал печатать
    window.socket.on('user_stopped_typing', (data) => {
        if (window.currentContext && data.contextId === window.currentContext.id) {
            console.log('⏹️ Пользователь перестал печатать');
            hideTypingIndicator();
        }
    });
    
    // Новый пост
    window.socket.on('new_post_received', (post) => {
        console.log('📝 Новый пост от:', post.userName);
        showNotification(`${post.userName} опубликовал новый пост`, 'info');
    });
    
    // Голосовой статус
    window.socket.on('voice_status_received', (data) => {
        console.log('🎤 Новый голосовой статус от:', data.userName);
        showNotification(`${data.userName} обновил голосовой статус`, 'info');
    });
    
    // Статистика сервера
    window.socket.on('stats', (stats) => {
        console.log('📊 Статистика сервера:', stats);
    });
    
    // Отключение
    window.socket.on('disconnect', (reason) => {
        console.log('❌ WebSocket отключен. Причина:', reason);
        
        if (reason === 'io server disconnect') {
            showNotification('Сервер отключил соединение', 'error');
        } else if (reason === 'transport close') {
            showNotification('Соединение потеряно', 'warning');
        } else {
            showNotification('Соединение прервано', 'warning');
        }
    });
    
    // Ошибка подключения
    window.socket.on('connect_error', (error) => {
        console.error('❌ Ошибка подключения:', error.message);
        reconnectAttempts++;
        
        if (reconnectAttempts <= MAX_RECONNECTS) {
            console.log(`🔄 Попытка переподключения ${reconnectAttempts}/${MAX_RECONNECTS}...`);
            showNotification(`Переподключение... (${reconnectAttempts}/${MAX_RECONNECTS})`, 'warning');
        } else {
            console.error('🚫 Превышено количество попыток переподключения');
            showNotification('Не удалось подключиться к серверу', 'error');
        }
    });
    
    // Успешное переподключение
    window.socket.on('reconnect', (attemptNumber) => {
        console.log(`🔄 Успешное переподключение после ${attemptNumber} попыток`);
        showNotification('Соединение восстановлено!', 'success');
        reconnectAttempts = 0;
        
        // Повторно отправляем информацию о пользователе
        if (window.currentUser) {
            window.socket.emit('user_update', {
                id: window.currentUser.id,
                username: window.currentUser.username,
                avatar: window.currentUser.avatar,
                online: true
            });
        }
    });
    
    // Попытка переподключения
    window.socket.on('reconnecting', (attemptNumber) => {
        console.log(`🔄 Попытка переподключения #${attemptNumber}`);
    });
    
    // Ошибка переподключения
    window.socket.on('reconnect_error', (error) => {
        console.error('❌ Ошибка переподключения:', error);
    });
    
    // Фатальная ошибка переподключения
    window.socket.on('reconnect_failed', () => {
        console.error('🚫 Не удалось переподключиться после всех попыток');
        showNotification('Не удалось восстановить соединение', 'error');
    });
}

// Показать индикатор печатания
function showTypingIndicator(userName) {
    const container = document.getElementById('messagesContainer');
    if (!container) return;
    
    // Убираем старый индикатор
    hideTypingIndicator();
    
    const indicator = document.createElement('div');
    indicator.id = 'typingIndicator';
    indicator.className = 'typing-indicator';
    indicator.innerHTML = `
        <div>${userName} печатает</div>
        <div class="typing-dots">
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
            <div class="typing-dot"></div>
        </div>
    `;
    
    container.appendChild(indicator);
    scrollToBottom();
}

// Скрыть индикатор печатания
function hideTypingIndicator() {
    const indicator = document.getElementById('typingIndicator');
    if (indicator) {
        indicator.remove();
    }
}

// Отправить событие "печатает"
function sendTypingEvent() {
    if (!window.socket || !window.socket.connected || !window.currentContext) return;
    
    window.socket.emit('typing', {
        contextId: window.currentContext.id
    });
    
    // Автоматически отправляем остановку через 2 секунды
    setTimeout(() => {
        if (window.socket && window.socket.connected) {
            window.socket.emit('stop_typing', {
                contextId: window.currentContext.id
            });
        }
    }, 2000);
}

// Проверка подключения
function isSocketConnected() {
    return window.socket && window.socket.connected;
}

// Отправить сообщение через WebSocket
function sendSocketMessage(message) {
    if (!window.socket || !window.socket.connected) {
        console.error('❌ WebSocket не подключен');
        showNotification('Нет соединения с сервером', 'error');
        return false;
    }
    
    try {
        window.socket.emit('send_message', message);
        console.log('📤 Сообщение отправлено на сервер');
        return true;
    } catch (error) {
        console.error('❌ Ошибка отправки сообщения:', error);
        return false;
    }
}

// Отправить контекст на сервер
function sendSocketContext(context) {
    if (!window.socket || !window.socket.connected) {
        console.error('❌ WebSocket не подключен');
        return false;
    }
    
    try {
        window.socket.emit('context_created', context);
        console.log('📝 Контекст создан на сервере');
        return true;
    } catch (error) {
        console.error('❌ Ошибка создания контекста:', error);
        return false;
    }
}

// Отправить пост
function sendSocketPost(post) {
    if (!window.socket || !window.socket.connected) {
        console.error('❌ WebSocket не подключен');
        return false;
    }
    
    try {
        window.socket.emit('new_post', post);
        console.log('📝 Пост отправлен на сервер');
        return true;
    } catch (error) {
        console.error('❌ Ошибка отправки поста:', error);
        return false;
    }
}

// Отправить голосовой статус
function sendVoiceStatus(voiceData) {
    if (!window.socket || !window.socket.connected) {
        console.error('❌ WebSocket не подключен');
        return false;
    }
    
    try {
        window.socket.emit('voice_status', voiceData);
        console.log('🎤 Голосовой статус отправлен');
        return true;
    } catch (error) {
        console.error('❌ Ошибка отправки голосового статуса:', error);
        return false;
    }
}

// Ручное отключение
function disconnectSocket() {
    if (window.socket) {
        isManualDisconnect = true;
        window.socket.disconnect();
        console.log('👋 WebSocket отключен вручную');
        showNotification('Соединение закрыто', 'info');
    }
}

// Инициализация при загрузке страницы
document.addEventListener('DOMContentLoaded', function() {
    console.log('📄 DOM загружен, настраиваю WebSocket...');
    
    // Ждем авторизации пользователя
    setTimeout(() => {
        if (window.currentUser && typeof initializeSocket === 'function') {
            console.log('🌐 Запускаю WebSocket для пользователя:', window.currentUser.username);
            initializeSocket();
        } else {
            console.log('⏳ Ожидаю авторизации для подключения WebSocket');
        }
    }, 1000);
});

// Экспортируем функции
window.initializeSocket = initializeSocket;
window.disconnectSocket = disconnectSocket;
window.isSocketConnected = isSocketConnected;
window.sendSocketMessage = sendSocketMessage;
window.sendSocketContext = sendSocketContext;
window.sendSocketPost = sendSocketPost;
window.sendVoiceStatus = sendVoiceStatus;
window.sendTypingEvent = sendTypingEvent;

console.log('✅ Socket.io клиент загружен');