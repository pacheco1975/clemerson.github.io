// script.js - SISTEMA COMPLETO AVANÇADO COM LIMITE PARA CLIENTES E DEVOLUÇÕES
// Dados iniciais
let clients = JSON.parse(localStorage.getItem('clients')) || [
    {
        id: 1,
        name: "João Silva",
        email: "joao@email.com",
        phone: "(11) 99999-9999",
        city: "São Paulo",
        date: "2023-10-01",
        limite: 5000.00,
        limite_utilizado: 0,
        limite_disponivel: 5000.00
    },
    {
        id: 2,
        name: "Maria Santos",
        email: "maria@email.com",
        phone: "(21) 98888-8888",
        city: "Rio de Janeiro",
        date: "2023-10-05",
        limite: 3000.00,
        limite_utilizado: 0,
        limite_disponivel: 3000.00
    }
];

let products = JSON.parse(localStorage.getItem('products')) || [
    { id: 1, code: "PROD001", name: "Notebook Dell", category: "Eletrônicos", price: 3500.00, stock: 15, status: "active" },
    { id: 2, code: "PROD002", name: "Mouse sem fio", category: "Periféricos", price: 89.90, stock: 42, status: "active" }
];

let sales = JSON.parse(localStorage.getItem('sales')) || [
    {
        id: 1,
        code: "VEND001",
        clientId: 1,
        clientName: "João Silva",
        date: "2023-10-12",
        items: 3,
        total: 3849.80,
        status: "completed",
        saleItems: [
            { productId: 1, productName: "Notebook Dell", quantity: 1, price: 3500.00, subtotal: 3500.00 },
            { productId: 2, productName: "Mouse sem fio", quantity: 2, price: 89.90, subtotal: 179.80 }
        ]
    }
];

// NOVO: Dados de devoluções
let returns = JSON.parse(localStorage.getItem('returns')) || [
    {
        id: 1,
        code: "DEV001",
        saleId: 1,
        saleCode: "VEND001",
        clientId: 1,
        clientName: "João Silva",
        date: "2023-10-15",
        items: 1,
        total: 89.90,
        status: "completed",
        reason: "Produto com defeito",
        returnItems: [
            { productId: 2, productName: "Mouse sem fio", quantity: 1, price: 89.90, subtotal: 89.90 }
        ]
    }
];

// Variáveis globais
let currentImportData = null;
let currentDataType = null;
let reportChart = null;
let limiteManager = null;

// ============================================
// SISTEMA DE LIMITE PARA CLIENTES
// ============================================
class LimiteManager {
    constructor() {
        this.config = {
            alerta_80_percent: true,
            alerta_90_percent: true,
            permitir_sobregiro: false,
            max_sobregiro: 0.2 // 20% do limite
        };

        this.carregarConfig();
    }

    carregarConfig() {
        const savedConfig = localStorage.getItem('limiteConfig');
        if (savedConfig) {
            this.config = { ...this.config, ...JSON.parse(savedConfig) };
        }
    }

    salvarConfig() {
        localStorage.setItem('limiteConfig', JSON.stringify(this.config));
    }

    // Verifica se cliente pode realizar compra
    verificarLimite(clienteId, valorCompra) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente) {
            return {
                sucesso: false,
                mensagem: 'Cliente não encontrado',
                podeComprar: false
            };
        }

        // Se cliente não tem limite definido, permite compra
        if (!cliente.limite || cliente.limite === 0) {
            return {
                sucesso: true,
                mensagem: 'Cliente sem limite definido - compra permitida',
                podeComprar: true,
                cliente: cliente
            };
        }

        const utilizado = cliente.limite_utilizado || 0;
        const disponivel = cliente.limite_disponivel || (cliente.limite - utilizado);

        // Verifica se há limite disponível
        if (valorCompra <= disponivel) {
            return {
                sucesso: true,
                mensagem: 'Limite disponível',
                podeComprar: true,
                cliente: cliente,
                disponivel: disponivel,
                utilizado: utilizado,
                percentual: cliente.limite > 0 ? (utilizado / cliente.limite) * 100 : 0
            };
        }

        // Verifica se permite sobregiro
        if (this.config.permitir_sobregiro) {
            const limiteComSobregiro = cliente.limite * (1 + this.config.max_sobregiro);
            const disponivelComSobregiro = limiteComSobregiro - utilizado;

            if (valorCompra <= disponivelComSobregiro) {
                return {
                    sucesso: true,
                    mensagem: 'Compra em sobregiro autorizada',
                    podeComprar: true,
                    cliente: cliente,
                    disponivel: disponivelComSobregiro,
                    utilizado: utilizado,
                    percentual: cliente.limite > 0 ? (utilizado / cliente.limite) * 100 : 0,
                    sobregiro: true
                };
            }
        }

        return {
            sucesso: false,
            mensagem: `Limite insuficiente. Disponível: R$ ${disponivel.toFixed(2)}`,
            podeComprar: false,
            cliente: cliente,
            disponivel: disponivel,
            utilizado: utilizado,
            percentual: cliente.limite > 0 ? (utilizado / cliente.limite) * 100 : 0
        };
    }

    // Atualiza limite após compra
    atualizarLimite(clienteId, valorCompra) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente) return false;

        // Inicializa campos de limite se não existirem
        if (cliente.limite === undefined) {
            cliente.limite = 0;
            cliente.limite_utilizado = 0;
            cliente.limite_disponivel = 0;
        }

        // Atualiza valores
        cliente.limite_utilizado = (cliente.limite_utilizado || 0) + valorCompra;
        cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;

        // Salva alterações
        const index = clients.findIndex(c => c.id === clienteId);
        if (index !== -1) {
            clients[index] = cliente;
            localStorage.setItem('clients', JSON.stringify(clients));
            if (window.app?.modules?.database) {
                window.app.modules.database.tables.clients = clients;
                window.app.modules.database.save('clients');
            }
        }

        // Verifica alertas
        this.verificarAlertas(cliente);

        return true;
    }

    // Reverte limite (para cancelamento de venda ou devolução)
    reverterLimite(clienteId, valorCompra) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente) return false;

        if (cliente.limite_utilizado !== undefined) {
            cliente.limite_utilizado = Math.max(0, cliente.limite_utilizado - valorCompra);
            cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;

            // Salva alterações
            const index = clients.findIndex(c => c.id === clienteId);
            if (index !== -1) {
                clients[index] = cliente;
                localStorage.setItem('clients', JSON.stringify(clients));
                if (window.app?.modules?.database) {
                    window.app.modules.database.tables.clients = clients;
                    window.app.modules.database.save('clients');
                }
            }
        }

        return true;
    }

    // Define novo limite para cliente
    definirLimite(clienteId, novoLimite) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente) return false;

        const limiteAntigo = cliente.limite || 0;
        const utilizado = cliente.limite_utilizado || 0;

        cliente.limite = parseFloat(novoLimite);
        cliente.limite_utilizado = Math.min(utilizado, cliente.limite);
        cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;

        // Salva alterações
        const index = clients.findIndex(c => c.id === clienteId);
        if (index !== -1) {
            clients[index] = cliente;
            localStorage.setItem('clients', JSON.stringify(clients));
            if (window.app?.modules?.database) {
                window.app.modules.database.tables.clients = clients;
                window.app.modules.database.save('clients');
            }

            // Registra alteração
            this.registrarAlteracaoLimite(clienteId, limiteAntigo, cliente.limite);

            return true;
        }

        return false;
    }

    // Ajusta limite utilizado (para edição de vendas)
    ajustarLimiteUtilizado(clienteId, valorAntigo, valorNovo) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente || !cliente.limite_utilizado) return false;

        const diferenca = valorNovo - valorAntigo;
        cliente.limite_utilizado += diferenca;
        cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;

        // Salva alterações
        const index = clients.findIndex(c => c.id === clienteId);
        if (index !== -1) {
            clients[index] = cliente;
            localStorage.setItem('clients', JSON.stringify(clients));
            if (window.app?.modules?.database) {
                window.app.modules.database.tables.clients = clients;
                window.app.modules.database.save('clients');
            }
        }

        return true;
    }

    // Verifica se precisa emitir alertas
    verificarAlertas(cliente) {
        if (!cliente.limite || cliente.limite <= 0) return;

        const percentual = (cliente.limite_utilizado / cliente.limite) * 100;

        if (this.config.alerta_80_percent && percentual >= 80 && percentual < 90) {
            window.app?.showToast(
                `Cliente ${cliente.name} atingiu 80% do limite (R$ ${cliente.limite_utilizado.toFixed(2)} de R$ ${cliente.limite.toFixed(2)})`,
                'warning'
            );
        }

        if (this.config.alerta_90_percent && percentual >= 90) {
            window.app?.showToast(
                `ALERTA: Cliente ${cliente.name} atingiu ${percentual.toFixed(0)}% do limite!`,
                'error'
            );
        }
    }

    // Registra alterações de limite
    registrarAlteracaoLimite(clienteId, limiteAntigo, limiteNovo) {
        const logs = JSON.parse(localStorage.getItem('limiteLogs') || '[]');
        const cliente = clients.find(c => c.id === clienteId);

        logs.push({
            id: logs.length + 1,
            clienteId: clienteId,
            clienteNome: cliente?.name || 'Desconhecido',
            data: new Date().toISOString(),
            limite_antigo: limiteAntigo,
            limite_novo: limiteNovo,
            usuario: window.app?.modules?.database?.getCurrentUser() || 'sistema'
        });

        localStorage.setItem('limiteLogs', JSON.stringify(logs));
    }

    // Obtém relatório de limites
    getRelatorioLimites() {
        const clientesComLimite = clients.filter(c => c.limite && c.limite > 0);

        return {
            totalClientes: clients.length,
            clientesComLimite: clientesComLimite.length,
            limiteTotal: clientesComLimite.reduce((sum, c) => sum + c.limite, 0),
            limiteUtilizado: clientesComLimite.reduce((sum, c) => sum + (c.limite_utilizado || 0), 0),
            limiteDisponivel: clientesComLimite.reduce((sum, c) => sum + (c.limite_disponivel || c.limite), 0),
            clientesEmAlerta: clientesComLimite.filter(c => {
                const percentual = (c.limite_utilizado / c.limite) * 100;
                return percentual >= 80;
            }).length,
            clientesNoLimite: clientesComLimite.filter(c => {
                const disponivel = c.limite_disponivel || (c.limite - (c.limite_utilizado || 0));
                return disponivel <= 0;
            }).length
        };
    }

    // Obtém histórico de limite do cliente
    getHistoricoLimite(clienteId) {
        const logs = JSON.parse(localStorage.getItem('limiteLogs') || '[]');
        return logs.filter(log => log.clienteId === clienteId)
            .sort((a, b) => new Date(b.data) - new Date(a.data));
    }

    // Reinicia limite do cliente (zera utilizado)
    reiniciarLimite(clienteId) {
        const cliente = clients.find(c => c.id === clienteId);
        if (!cliente) return false;

        const limiteAntigo = cliente.limite;

        cliente.limite_utilizado = 0;
        cliente.limite_disponivel = cliente.limite;

        // Salva alterações
        const index = clients.findIndex(c => c.id === clienteId);
        if (index !== -1) {
            clients[index] = cliente;
            localStorage.setItem('clients', JSON.stringify(clients));
            if (window.app?.modules?.database) {
                window.app.modules.database.tables.clients = clients;
                window.app.modules.database.save('clients');
            }

            // Registra reinício
            this.registrarAlteracaoLimite(clienteId, limiteAntigo, cliente.limite);

            return true;
        }

        return false;
    }
}

// ============================================
// 1. SISTEMA DE BANCO DE DADOS AVANÇADO
// ============================================
class Database {
    constructor() {
        this.tables = {
            clients: JSON.parse(localStorage.getItem('clients') || '[]'),
            products: JSON.parse(localStorage.getItem('products') || '[]'),
            sales: JSON.parse(localStorage.getItem('sales') || '[]'),
            returns: JSON.parse(localStorage.getItem('returns') || '[]'), // NOVO
            users: JSON.parse(localStorage.getItem('users') || '[]'),
            logs: JSON.parse(localStorage.getItem('logs') || '[]')
        };
    }

    async insert(table, data) {
        const newId = this.tables[table].length > 0
            ? Math.max(...this.tables[table].map(item => item.id)) + 1
            : 1;

        const record = { id: newId, ...data, createdAt: new Date().toISOString() };
        this.tables[table].push(record);
        this.save(table);

        this.log('INSERT', table, record);
        return record;
    }

    async update(table, id, data) {
        const index = this.tables[table].findIndex(item => item.id === id);
        if (index === -1) throw new Error('Registro não encontrado');

        this.tables[table][index] = {
            ...this.tables[table][index],
            ...data,
            updatedAt: new Date().toISOString()
        };

        this.save(table);
        this.log('UPDATE', table, { id, ...data });
        return this.tables[table][index];
    }

    async delete(table, id) {
        const index = this.tables[table].findIndex(item => item.id === id);
        if (index === -1) throw new Error('Registro não encontrado');

        const deleted = this.tables[table].splice(index, 1)[0];
        this.save(table);
        this.log('DELETE', table, { id });
        return deleted;
    }

    async query(table, filters = {}) {
        let results = this.tables[table];

        Object.entries(filters).forEach(([key, value]) => {
            if (value !== undefined && value !== '') {
                results = results.filter(item =>
                    String(item[key]).toLowerCase().includes(String(value).toLowerCase())
                );
            }
        });

        return results;
    }

    save(table) {
        localStorage.setItem(table, JSON.stringify(this.tables[table]));
        // Atualizar variáveis globais
        if (table === 'clients') clients = this.tables.clients;
        if (table === 'products') products = this.tables.products;
        if (table === 'sales') sales = this.tables.sales;
        if (table === 'returns') returns = this.tables.returns; // NOVO
    }

    log(action, table, data) {
        this.tables.logs.push({
            id: this.tables.logs.length + 1,
            action,
            table,
            data,
            timestamp: new Date().toISOString(),
            user: this.getCurrentUser() || 'system'
        });
        localStorage.setItem('logs', JSON.stringify(this.tables.logs));
    }

    getCurrentUser() {
        return localStorage.getItem('currentUser');
    }

    async backup() {
        const backup = {
            timestamp: new Date().toISOString(),
            version: '1.0',
            data: this.tables
        };

        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        return blob;
    }

    async restore(backupData) {
        try {
            const parsed = JSON.parse(backupData);
            Object.keys(parsed.data).forEach(table => {
                localStorage.setItem(table, JSON.stringify(parsed.data[table]));
                this.tables[table] = parsed.data[table];
            });
            return true;
        } catch (error) {
            throw new Error('Backup inválido');
        }
    }
}

// ============================================
// 2. SISTEMA DE CACHE INTELIGENTE
// ============================================
class SmartCache {
    constructor(namespace = 'app-cache') {
        this.namespace = namespace;
        this.cache = new Map();
        this.loadFromStorage();
    }

    set(key, value, ttl = 300000) {
        const item = {
            value,
            expiresAt: Date.now() + ttl,
            timestamp: Date.now()
        };

        this.cache.set(key, item);
        this.saveToStorage();
        return value;
    }

    get(key) {
        const item = this.cache.get(key);

        if (!item) return null;

        if (Date.now() > item.expiresAt) {
            this.cache.delete(key);
            this.saveToStorage();
            return null;
        }

        return item.value;
    }

    delete(key) {
        const deleted = this.cache.delete(key);
        this.saveToStorage();
        return deleted;
    }

    async getOrSet(key, fetchFn, ttl = 300000) {
        const cached = this.get(key);
        if (cached !== null) return cached;

        const value = await fetchFn();
        this.set(key, value, ttl);
        return value;
    }

    saveToStorage() {
        const data = {};
        this.cache.forEach((value, key) => {
            data[key] = value;
        });
        localStorage.setItem(this.namespace, JSON.stringify(data));
    }

    loadFromStorage() {
        const data = JSON.parse(localStorage.getItem(this.namespace) || '{}');
        Object.entries(data).forEach(([key, item]) => {
            if (Date.now() < item.expiresAt) {
                this.cache.set(key, item);
            }
        });
    }
}

// ============================================
// 3. SISTEMA DE NOTIFICAÇÕES
// ============================================
class NotificationSystem {
    constructor() {
        this.notifications = JSON.parse(localStorage.getItem('notifications') || '[]');
        this.listeners = [];
    }

    addNotification(notification) {
        const newNotification = {
            id: Date.now(),
            type: notification.type || 'info',
            title: notification.title,
            message: notification.message,
            timestamp: new Date().toISOString(),
            read: false,
            action: notification.action
        };

        this.notifications.unshift(newNotification);
        this.save();
        this.notifyListeners();

        this.showToast(newNotification);
    }

    showToast(notification) {
        const toast = document.createElement('div');
        toast.className = `toast toast-${notification.type}`;
        toast.innerHTML = `
            <div class="toast-header">
                <strong>${notification.title}</strong>
                <button class="toast-close">&times;</button>
            </div>
            <div class="toast-body">${notification.message}</div>
        `;

        document.body.appendChild(toast);

        toast.querySelector('.toast-close').addEventListener('click', () => {
            toast.remove();
        });

        setTimeout(() => {
            if (toast.parentNode) toast.remove();
        }, 5000);
    }

    markAsRead(id) {
        const notification = this.notifications.find(n => n.id === id);
        if (notification) {
            notification.read = true;
            this.save();
            this.notifyListeners();
        }
    }

    markAllAsRead() {
        this.notifications.forEach(n => n.read = true);
        this.save();
        this.notifyListeners();
    }

    getUnreadCount() {
        return this.notifications.filter(n => !n.read).length;
    }

    addListener(callback) {
        this.listeners.push(callback);
    }

    notifyListeners() {
        this.listeners.forEach(callback => callback(this.notifications));
    }

    save() {
        localStorage.setItem('notifications', JSON.stringify(this.notifications));
    }
}

// ============================================
// 4. APLICAÇÃO PRINCIPAL
// ============================================
class Application {
    constructor() {
        this.modules = {
            database: null,
            cache: null,
            notifications: null,
            limiteManager: null
        };
    }

    async init() {
        console.log('Sistema avançado iniciando...');

        // Inicializar módulos
        this.modules.database = new Database();
        this.modules.cache = new SmartCache();
        this.modules.notifications = new NotificationSystem();
        this.modules.limiteManager = new LimiteManager();
        limiteManager = this.modules.limiteManager;

        // Configurar notificações
        this.modules.notifications.addListener((notifications) => {
            this.updateNotificationBadge(notifications);
        });

        // Inicializar funcionalidades originais
        initNavigation();
        initDashboard();
        loadClients();
        loadProducts();
        loadSales();
        loadReturns(); // NOVO
        initModal();
        initCharts();
        initSearchEvents();
        initImportExport();
        initAdvancedFeatures();

        // Configurar eventos globais
        this.setupGlobalEvents();

        // Verificar notificações pendentes
        this.checkNotifications();

        // Verificar limites de clientes
        this.checkLimites();

        console.log('Sistema avançado pronto!');
    }

    setupGlobalEvents() {
        // Teclas de atalho
        document.addEventListener('keydown', (e) => {
            // Ctrl+S para salvar
            if (e.ctrlKey && e.key === 's') {
                e.preventDefault();
                this.saveCurrentForm();
            }

            // Ctrl+E para exportar
            if (e.ctrlKey && e.key === 'e') {
                e.preventDefault();
                this.quickExport();
            }

            // Ctrl+P para imprimir
            if (e.ctrlKey && e.key === 'p') {
                e.preventDefault();
                this.quickPrint();
            }

            // Esc para fechar modais
            if (e.key === 'Escape') {
                const modal = document.getElementById('modal');
                if (modal && modal.classList.contains('active')) {
                    modal.classList.remove('active');
                }
            }
        });

        // Eventos offline/online
        window.addEventListener('online', () => {
            this.showToast('Conexão restaurada', 'success');
        });

        window.addEventListener('offline', () => {
            this.showToast('Você está offline', 'warning');
        });

        // Botão de notificações
        this.createNotificationButton();
    }

    createNotificationButton() {
        const header = document.querySelector('header .header-content');
        if (!header) return;

        const notificationBtn = document.createElement('button');
        notificationBtn.id = 'notification-btn';
        notificationBtn.className = 'notification-icon';
        notificationBtn.innerHTML = '<i class="fas fa-bell"></i>';
        notificationBtn.title = 'Notificações';

        notificationBtn.addEventListener('click', () => {
            this.showNotificationsPanel();
        });

        header.appendChild(notificationBtn);
    }

    updateNotificationBadge(notifications) {
        const unreadCount = notifications.filter(n => !n.read).length;
        const badge = document.getElementById('notification-badge');

        if (unreadCount > 0) {
            if (!badge) {
                const newBadge = document.createElement('span');
                newBadge.className = 'notification-badge';
                newBadge.id = 'notification-badge';
                document.getElementById('notification-btn').appendChild(newBadge);
            }
            document.getElementById('notification-badge').textContent = unreadCount;
        } else if (badge) {
            badge.remove();
        }
    }

    showNotificationsPanel() {
        // Fechar painel existente
        const existingPanel = document.getElementById('notifications-panel');
        if (existingPanel) {
            existingPanel.remove();
            return;
        }

        const panel = document.createElement('div');
        panel.id = 'notifications-panel';
        panel.className = 'notifications-panel';

        const unreadNotifications = this.modules.notifications.notifications.filter(n => !n.read);

        panel.innerHTML = `
            <div class="notifications-header">
                <h3>Notificações (${unreadNotifications.length})</h3>
                <button class="close-panel">&times;</button>
            </div>
            <div class="notifications-list">
                ${unreadNotifications.length > 0 ?
                unreadNotifications.map(n => `
                        <div class="notification-item ${n.type}">
                            <div class="notification-title">${n.title}</div>
                            <div class="notification-message">${n.message}</div>
                            <div class="notification-time">${new Date(n.timestamp).toLocaleTimeString()}</div>
                        </div>
                    `).join('') :
                '<div class="no-notifications">Nenhuma notificação não lida</div>'
            }
            </div>
            ${unreadNotifications.length > 0 ?
                '<div class="p-2"><button class="btn btn-secondary w-100" id="mark-all-read">Marcar todas como lidas</button></div>' : ''
            }
        `;

        document.body.appendChild(panel);

        // Event listeners
        panel.querySelector('.close-panel').addEventListener('click', () => {
            panel.remove();
        });

        document.getElementById('mark-all-read')?.addEventListener('click', () => {
            this.modules.notifications.markAllAsRead();
            panel.remove();
        });

        // Fechar ao clicar fora
        setTimeout(() => {
            document.addEventListener('click', (e) => {
                if (!panel.contains(e.target) && e.target.id !== 'notification-btn') {
                    panel.remove();
                }
            });
        }, 100);
    }

    showToast(message, type = 'info') {
        this.modules.notifications.addNotification({
            type,
            title: type === 'error' ? 'Erro' :
                type === 'success' ? 'Sucesso' :
                    type === 'warning' ? 'Aviso' : 'Informação',
            message
        });
    }

    saveCurrentForm() {
        const activeForm = document.querySelector('form:focus-within');
        if (activeForm) {
            const saveBtn = activeForm.querySelector('#save-btn') ||
                activeForm.closest('.modal').querySelector('#save-btn');
            if (saveBtn) {
                saveBtn.click();
                this.showToast('Formulário salvo', 'success');
            }
        }
    }

    quickExport() {
        const currentTab = document.querySelector('.tab-content.active');
        if (currentTab) {
            const tabId = currentTab.id;
            let dataType = '';

            if (tabId.includes('client')) dataType = 'clients';
            else if (tabId.includes('product')) dataType = 'products';
            else if (tabId.includes('sale')) dataType = 'sales';
            else if (tabId.includes('return')) dataType = 'returns'; // NOVO

            if (dataType) {
                exportData(dataType, 'csv');
                this.showToast(`Dados de ${dataType} exportados`, 'success');
            }
        }
    }

    quickPrint() {
        const currentTab = document.querySelector('.tab-content.active');
        if (currentTab && currentTab.id === 'sales') {
            // Se estiver na aba de vendas, oferecer para imprimir a última venda
            if (sales.length > 0) {
                const lastSale = sales[sales.length - 1];
                const confirmPrint = confirm(`Deseja imprimir comprovante da última venda?\nCódigo: ${lastSale.code}\nCliente: ${lastSale.clientName}`);
                if (confirmPrint) {
                    imprimirComprovante(lastSale);
                }
            }
        }
    }

    checkNotifications() {
        // Verificar estoque baixo
        const lowStock = products.filter(p => p.stock < 10 && p.status === 'active');
        if (lowStock.length > 0) {
            this.modules.notifications.addNotification({
                type: 'warning',
                title: 'Estoque Baixo',
                message: `${lowStock.length} produtos com estoque abaixo de 10 unidades`
            });
        }

        // Verificar vendas recentes
        const today = new Date().toISOString().split('T')[0];
        const todaySales = sales.filter(s => s.date === today);
        if (todaySales.length > 0) {
            const totalToday = todaySales.reduce((sum, sale) => sum + sale.total, 0);
            this.modules.notifications.addNotification({
                type: 'info',
                title: 'Vendas Hoje',
                message: `${todaySales.length} vendas realizadas hoje - Total: R$ ${totalToday.toFixed(2)}`
            });
        }
    }

    checkLimites() {
        // Verificar clientes com limite crítico
        const clientesComLimiteCritico = clients.filter(c => {
            if (!c.limite || c.limite <= 0) return false;
            const percentual = ((c.limite_utilizado || 0) / c.limite) * 100;
            return percentual >= 90;
        });

        if (clientesComLimiteCritico.length > 0) {
            this.modules.notifications.addNotification({
                type: 'error',
                title: 'Limites Críticos',
                message: `${clientesComLimiteCritico.length} cliente(s) com limite acima de 90%`
            });
        }

        // Verificar clientes sem limite
        const clientesSemLimite = clients.filter(c => !c.limite || c.limite === 0);
        if (clientesSemLimite.length > 0) {
            this.modules.notifications.addNotification({
                type: 'warning',
                title: 'Clientes Sem Limite',
                message: `${clientesSemLimite.length} cliente(s) sem limite definido`
            });
        }
    }
}

// ============================================
// FUNÇÕES ORIGINAIS DO SISTEMA MODIFICADAS
// ============================================

// INICIALIZAÇÃO
document.addEventListener('DOMContentLoaded', function () {
    window.app = new Application();
    window.app.init();
});

// 1. NAVEGAÇÃO
function initNavigation() {
    document.querySelectorAll('.menu li').forEach(item => {
        item.addEventListener('click', function () {
            const tabId = this.getAttribute('data-tab');

            document.querySelectorAll('.menu li').forEach(li => li.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));

            this.classList.add('active');

            const tab = document.getElementById(tabId);
            if (tab) {
                tab.classList.add('active');

                if (tabId === 'dashboard') {
                    updateDashboard();
                } else if (tabId === 'returns') {
                    loadReturns();
                }
            }
        });
    });

    document.getElementById('add-client-btn')?.addEventListener('click', () => openModal('client'));
    document.getElementById('add-product-btn')?.addEventListener('click', () => openModal('product'));
    document.getElementById('add-sale-btn')?.addEventListener('click', () => openModal('sale'));
    document.getElementById('add-return-btn')?.addEventListener('click', () => openModal('return')); // NOVO
    document.getElementById('generate-report')?.addEventListener('click', generateReport);
}

// 2. DASHBOARD - ATUALIZADO COM LIMITES
function initDashboard() {
    updateDashboard();
}

function updateDashboard() {
    document.getElementById('client-count').textContent = clients.length;
    document.getElementById('product-count').textContent = products.length;
    document.getElementById('sale-count').textContent = sales.length;

    const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);
    document.getElementById('revenue-total').textContent = `R$ ${totalRevenue.toFixed(2).replace('.', ',')}`;

    updateRecentSales();
    updateStockList();

    // Atualizar estatísticas de limites se existirem
    if (window.app?.modules?.limiteManager) {
        updateLimitesStats();
    }

    // Atualizar estatísticas avançadas se existirem
    if (window.app && typeof updateAdvancedStats === 'function') {
        updateAdvancedStats();
    }
}

function updateRecentSales() {
    const tbody = document.getElementById('recent-sales-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    const recentSales = [...sales]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5);

    recentSales.forEach(sale => {
        const row = document.createElement('tr');
        const saleDate = new Date(sale.date);
        const formattedDate = saleDate.toLocaleDateString('pt-BR');

        let statusClass, statusText;
        if (sale.status === 'completed') {
            statusClass = 'status-completed';
            statusText = 'Concluída';
        } else if (sale.status === 'pending') {
            statusClass = 'status-pending';
            statusText = 'Pendente';
        } else {
            statusClass = 'status-inactive';
            statusText = 'Cancelada';
        }

        row.innerHTML = `
            <td>${sale.code}</td>
            <td>${sale.clientName}</td>
            <td>${formattedDate}</td>
            <td>R$ ${sale.total.toFixed(2).replace('.', ',')}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
        `;

        tbody.appendChild(row);
    });
}

function updateStockList() {
    const tbody = document.getElementById('stock-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    const lowStock = [...products]
        .filter(p => p.status === 'active' && p.stock < 20)
        .sort((a, b) => a.stock - b.stock)
        .slice(0, 5);

    lowStock.forEach(product => {
        const row = document.createElement('tr');

        let stockClass = '';
        if (product.stock < 10) {
            stockClass = 'status-inactive';
        } else if (product.stock < 20) {
            stockClass = 'status-pending';
        } else {
            stockClass = 'status-active';
        }

        row.innerHTML = `
            <td>${product.name}</td>
            <td><span class="status-badge ${stockClass}">${product.stock} unidades</span></td>
            <td>${product.category}</td>
        `;

        tbody.appendChild(row);
    });
}

function updateLimitesStats() {
    const limitesStats = document.getElementById('limites-stats');
    if (!limitesStats && window.app?.modules?.limiteManager) {
        // Adicionar seção de limites ao dashboard
        const dashboard = document.querySelector('.dashboard-content .row');
        if (dashboard) {
            const statsHTML = `
                <div class="card">
                    <div class="card-header">
                        <h3>Limites de Crédito</h3>
                    </div>
                    <div class="card-body">
                        <div class="stats-grid">
                            <div class="stat-item">
                                <span class="stat-label">Clientes com Limite</span>
                                <span class="stat-value" id="clientes-com-limite">0</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">Limite Total</span>
                                <span class="stat-value" id="limite-total">R$ 0,00</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">Limite Utilizado</span>
                                <span class="stat-value" id="limite-utilizado">R$ 0,00</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">Limite Disponível</span>
                                <span class="stat-value" id="limite-disponivel">R$ 0,00</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">Em Alerta (>80%)</span>
                                <span class="stat-value" id="clientes-em-alerta">0</span>
                            </div>
                            <div class="stat-item">
                                <span class="stat-label">No Limite (100%)</span>
                                <span class="stat-value" id="clientes-no-limite">0</span>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = statsHTML;
            dashboard.appendChild(tempDiv.firstChild);
        }
    }

    // Atualizar estatísticas
    if (window.app?.modules?.limiteManager) {
        const relatorio = window.app.modules.limiteManager.getRelatorioLimites();

        if (document.getElementById('clientes-com-limite')) {
            document.getElementById('clientes-com-limite').textContent = relatorio.clientesComLimite;
        }
        if (document.getElementById('limite-total')) {
            document.getElementById('limite-total').textContent = `R$ ${relatorio.limiteTotal.toFixed(2).replace('.', ',')}`;
        }
        if (document.getElementById('limite-utilizado')) {
            document.getElementById('limite-utilizado').textContent = `R$ ${relatorio.limiteUtilizado.toFixed(2).replace('.', ',')}`;
        }
        if (document.getElementById('limite-disponivel')) {
            document.getElementById('limite-disponivel').textContent = `R$ ${relatorio.limiteDisponivel.toFixed(2).replace('.', ',')}`;
        }
        if (document.getElementById('clientes-em-alerta')) {
            document.getElementById('clientes-em-alerta').textContent = relatorio.clientesEmAlerta;
        }
        if (document.getElementById('clientes-no-limite')) {
            document.getElementById('clientes-no-limite').textContent = relatorio.clientesNoLimite;
        }
    }
}

// 3. CLIENTES - ATUALIZADO COM LIMITES
function loadClients() {
    const tbody = document.getElementById('client-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    clients.forEach(client => {
        const row = document.createElement('tr');
        const clientDate = new Date(client.date);
        const formattedDate = clientDate.toLocaleDateString('pt-BR');

        // Verifica se cliente tem limite
        const temLimite = client.limite && client.limite > 0;
        const utilizado = client.limite_utilizado || 0;
        const disponivel = client.limite_disponivel || (temLimite ? client.limite : 0);
        const percentual = temLimite ? (utilizado / client.limite * 100) : 0;

        let statusLimite = '';
        if (!temLimite) {
            statusLimite = '<span class="limite-badge sem-limite">Sem limite</span>';
        } else if (percentual >= 90) {
            statusLimite = `<span class="limite-badge critico">Crítico (${percentual.toFixed(0)}%)</span>`;
        } else if (percentual >= 80) {
            statusLimite = `<span class="limite-badge alerta">Alerta (${percentual.toFixed(0)}%)</span>`;
        } else {
            statusLimite = `<span class="limite-badge normal">Normal (${percentual.toFixed(0)}%)</span>`;
        }

        row.innerHTML = `
            <td>${client.id}</td>
            <td>${client.name}</td>
            <td>${client.email}</td>
            <td>${client.phone}</td>
            <td>${client.city}</td>
            <td>${formattedDate}</td>
            <td>
                ${temLimite ? `
                    <div class="limite-info-compact">
                        <div>R$ ${disponivel.toFixed(2)}</div>
                        <small>de R$ ${client.limite.toFixed(2)}</small>
                    </div>
                ` : 'Sem limite'}
            </td>
            <td>${statusLimite}</td>
            <td class="table-actions">
                <button class="action-btn edit-btn" data-id="${client.id}" title="Editar">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="action-btn limit-btn" data-id="${client.id}" title="Gerenciar Limite">
                    <i class="fas fa-chart-line"></i>
                </button>
                <button class="action-btn delete-btn" data-id="${client.id}" title="Excluir">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;

        tbody.appendChild(row);
    });

    // Eventos para botões existentes
    document.querySelectorAll('#client-table-body .edit-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const clientId = parseInt(this.getAttribute('data-id'));
            openModal('client', clientId);
        });
    });

    // Evento para botão de gerenciar limite
    document.querySelectorAll('#client-table-body .limit-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const clientId = parseInt(this.getAttribute('data-id'));
            openLimiteModal(clientId);
        });
    });

    document.querySelectorAll('#client-table-body .delete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const clientId = parseInt(this.getAttribute('data-id'));
            if (confirm('Tem certeza que deseja excluir este cliente?')) {
                clients = clients.filter(c => c.id !== clientId);
                localStorage.setItem('clients', JSON.stringify(clients));
                if (window.app?.modules?.database) {
                    window.app.modules.database.tables.clients = clients;
                }
                loadClients();
                updateDashboard();
                window.app?.showToast('Cliente excluído com sucesso!', 'success');
            }
        });
    });
}

// 4. PRODUTOS
function loadProducts() {
    const tbody = document.getElementById('product-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    products.forEach(product => {
        const row = document.createElement('tr');

        let statusClass, statusText;
        if (product.status === 'active') {
            statusClass = 'status-active';
            statusText = 'Ativo';
        } else {
            statusClass = 'status-inactive';
            statusText = 'Inativo';
        }

        row.innerHTML = `
            <td>${product.code}</td>
            <td>${product.name}</td>
            <td>${product.category}</td>
            <td>R$ ${product.price.toFixed(2).replace('.', ',')}</td>
            <td>${product.stock}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td class="table-actions">
                <button class="action-btn edit-btn" data-id="${product.id}">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="action-btn delete-btn" data-id="${product.id}">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;

        tbody.appendChild(row);
    });

    document.querySelectorAll('#product-table-body .edit-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const productId = parseInt(this.getAttribute('data-id'));
            openModal('product', productId);
        });
    });

    document.querySelectorAll('#product-table-body .delete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const productId = parseInt(this.getAttribute('data-id'));
            if (confirm('Tem certeza que deseja excluir este produto?')) {
                products = products.filter(p => p.id !== productId);
                localStorage.setItem('products', JSON.stringify(products));
                if (window.app?.modules?.database) {
                    window.app.modules.database.tables.products = products;
                }
                loadProducts();
                updateDashboard();
                window.app?.showToast('Produto excluído com sucesso!', 'success');
            }
        });
    });
}

// 5. VENDAS - ATUALIZADO COM VERIFICAÇÃO DE LIMITE
function loadSales() {
    const tbody = document.getElementById('sale-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    sales.forEach(sale => {
        const row = document.createElement('tr');
        const saleDate = new Date(sale.date);
        const formattedDate = saleDate.toLocaleDateString('pt-BR');

        let statusClass, statusText;
        if (sale.status === 'completed') {
            statusClass = 'status-completed';
            statusText = 'Concluída';
        } else if (sale.status === 'pending') {
            statusClass = 'status-pending';
            statusText = 'Pendente';
        } else {
            statusClass = 'status-inactive';
            statusText = 'Cancelada';
        }

        row.innerHTML = `
            <td>${sale.code}</td>
            <td>${sale.clientName}</td>
            <td>${formattedDate}</td>
            <td>${sale.items}</td>
            <td>R$ ${sale.total.toFixed(2).replace('.', ',')}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td class="table-actions">
                <button class="action-btn return-btn" data-id="${sale.id}" title="Registrar Devolução">
                    <i class="fas fa-undo"></i>
                </button>
                <button class="action-btn print-btn" data-id="${sale.id}" title="Imprimir Comprovante">
                    <i class="fas fa-print"></i>
                </button>
                <button class="action-btn edit-btn" data-id="${sale.id}" title="Editar">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="action-btn delete-btn" data-id="${sale.id}" title="Excluir">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;

        tbody.appendChild(row);
    });

    // Adicionar evento para o botão de devolução (NOVO)
    document.querySelectorAll('#sale-table-body .return-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const saleId = parseInt(this.getAttribute('data-id'));
            const sale = sales.find(s => s.id === saleId);
            if (sale) {
                openModal('return', null, saleId);
            }
        });
    });

    // Adicionar evento para o botão de impressão
    document.querySelectorAll('#sale-table-body .print-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const saleId = parseInt(this.getAttribute('data-id'));
            const sale = sales.find(s => s.id === saleId);
            if (sale) {
                imprimirComprovante(sale);
            }
        });
    });

    document.querySelectorAll('#sale-table-body .edit-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const saleId = parseInt(this.getAttribute('data-id'));
            openModal('sale', saleId);
        });
    });

    document.querySelectorAll('#sale-table-body .delete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const saleId = parseInt(this.getAttribute('data-id'));
            const sale = sales.find(s => s.id === saleId);

            if (sale && confirm('Tem certeza que deseja excluir esta venda?')) {
                // Reverte limite se venda estiver concluída
                if (sale.status === 'completed' && limiteManager) {
                    limiteManager.reverterLimite(sale.clientId, sale.total);
                }

                sales = sales.filter(s => s.id !== saleId);
                localStorage.setItem('sales', JSON.stringify(sales));
                if (window.app?.modules?.database) {
                    window.app.modules.database.tables.sales = sales;
                }
                loadSales();
                updateDashboard();
                window.app?.showToast('Venda excluída com sucesso!', 'success');
            }
        });
    });
}

// 5.1. DEVOLUÇÕES - NOVO SISTEMA
function loadReturns() {
    const tbody = document.getElementById('return-table-body');
    if (!tbody) return;

    tbody.innerHTML = '';

    returns.forEach(returnItem => {
        const row = document.createElement('tr');
        const returnDate = new Date(returnItem.date);
        const formattedDate = returnDate.toLocaleDateString('pt-BR');

        let statusClass, statusText;
        if (returnItem.status === 'completed') {
            statusClass = 'status-completed';
            statusText = 'Concluída';
        } else if (returnItem.status === 'pending') {
            statusClass = 'status-pending';
            statusText = 'Pendente';
        } else {
            statusClass = 'status-inactive';
            statusText = 'Cancelada';
        }

        row.innerHTML = `
            <td>${returnItem.code}</td>
            <td>${returnItem.clientName}</td>
            <td>${returnItem.saleCode}</td>
            <td>${formattedDate}</td>
            <td>${returnItem.items}</td>
            <td>R$ ${returnItem.total.toFixed(2).replace('.', ',')}</td>
            <td>${returnItem.reason || ''}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td class="table-actions">
                <button class="action-btn view-btn" data-id="${returnItem.id}" title="Visualizar">
                    <i class="fas fa-eye"></i>
                </button>
                <button class="action-btn print-btn" data-id="${returnItem.id}" title="Imprimir Comprovante">
                    <i class="fas fa-print"></i>
                </button>
                <button class="action-btn delete-btn" data-id="${returnItem.id}" title="Excluir">
                    <i class="fas fa-trash"></i>
                </button>
            </td>
        `;

        tbody.appendChild(row);
    });

    // Eventos para botões
    document.querySelectorAll('#return-table-body .view-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const returnId = parseInt(this.getAttribute('data-id'));
            viewReturn(returnId);
        });
    });

    document.querySelectorAll('#return-table-body .print-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const returnId = parseInt(this.getAttribute('data-id'));
            const returnItem = returns.find(r => r.id === returnId);
            if (returnItem) {
                imprimirComprovanteDevolucao(returnItem);
            }
        });
    });

    document.querySelectorAll('#return-table-body .delete-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const returnId = parseInt(this.getAttribute('data-id'));
            deleteReturn(returnId);
        });
    });
}

// Função para visualizar devolução
function viewReturn(returnId) {
    const returnItem = returns.find(r => r.id === returnId);
    if (!returnItem) return;

    const modal = document.getElementById('modal');
    const modalTitle = document.getElementById('modal-title');
    const form = document.getElementById('modal-form');

    if (!modal || !modalTitle || !form) return;

    modalTitle.textContent = `Detalhes da Devolução - ${returnItem.code}`;

    // Gerar lista de produtos devolvidos
    let produtosHTML = '';
    if (returnItem.returnItems && returnItem.returnItems.length > 0) {
        produtosHTML = returnItem.returnItems.map(item => `
            <div class="return-item-detail">
                <strong>${item.productName}</strong><br>
                <small>Quantidade: ${item.quantity} | Preço: R$ ${item.price.toFixed(2)} | Subtotal: R$ ${item.subtotal.toFixed(2)}</small>
            </div>
        `).join('');
    }

    form.innerHTML = `
        <div class="return-details">
            <div class="info-grid">
                <div class="info-item">
                    <label>Código da Devolução:</label>
                    <p>${returnItem.code}</p>
                </div>
                <div class="info-item">
                    <label>Venda Original:</label>
                    <p>${returnItem.saleCode}</p>
                </div>
                <div class="info-item">
                    <label>Cliente:</label>
                    <p>${returnItem.clientName}</p>
                </div>
                <div class="info-item">
                    <label>Data:</label>
                    <p>${new Date(returnItem.date).toLocaleDateString('pt-BR')}</p>
                </div>
                <div class="info-item">
                    <label>Status:</label>
                    <p><span class="status-badge ${returnItem.status === 'completed' ? 'status-completed' : 'status-pending'}">
                        ${returnItem.status === 'completed' ? 'Concluída' : 'Pendente'}
                    </span></p>
                </div>
                <div class="info-item">
                    <label>Valor Total:</label>
                    <p>R$ ${returnItem.total.toFixed(2)}</p>
                </div>
            </div>
            
            <div class="form-group">
                <label>Motivo da Devolução:</label>
                <div class="reason-box">${returnItem.reason || 'Não informado'}</div>
            </div>
            
            <div class="form-group">
                <label>Produtos Devolvidos:</label>
                ${produtosHTML || '<p>Nenhum produto listado</p>'}
            </div>
            
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" onclick="document.getElementById('modal').classList.remove('active')">
                    Fechar
                </button>
            </div>
        </div>
    `;

    modal.classList.add('active');
}

// Função para excluir devolução
function deleteReturn(returnId) {
    const returnItem = returns.find(r => r.id === returnId);
    
    if (returnItem && confirm('Tem certeza que deseja excluir esta devolução?')) {
        // Reverter estoque e limite se devolução estiver concluída
        if (returnItem.status === 'completed') {
            // Reverter estoque (remover produtos devolvidos do estoque)
            if (returnItem.returnItems) {
                returnItem.returnItems.forEach(item => {
                    const product = products.find(p => p.id === item.productId);
                    if (product) {
                        product.stock = Math.max(0, product.stock - item.quantity);
                    }
                });
            }
            
            // Reverter limite do cliente (adicionar o valor de volta ao limite utilizado)
            if (limiteManager && returnItem.clientId) {
                limiteManager.atualizarLimite(returnItem.clientId, returnItem.total);
            }
        }
        
        returns = returns.filter(r => r.id !== returnId);
        localStorage.setItem('returns', JSON.stringify(returns));
        
        if (window.app?.modules?.database) {
            window.app.modules.database.tables.returns = returns;
            window.app.modules.database.tables.products = products;
        }
        
        loadReturns();
        loadProducts();
        updateDashboard();
        window.app?.showToast('Devolução excluída com sucesso!', 'success');
    }
}

// 6. FUNÇÃO PARA ABRIR MODAL DE GERENCIAMENTO DE LIMITE
function openLimiteModal(clientId) {
    const cliente = clients.find(c => c.id === clientId);
    if (!cliente) return;

    const modal = document.getElementById('modal');
    const modalTitle = document.getElementById('modal-title');
    const form = document.getElementById('modal-form');

    if (!modal || !modalTitle || !form) return;

    modalTitle.textContent = `Gerenciar Limite - ${cliente.name}`;

    // Calcula estatísticas
    const utilizado = cliente.limite_utilizado || 0;
    const limiteAtual = cliente.limite || 0;
    const disponivel = cliente.limite_disponivel || (limiteAtual - utilizado);
    const percentual = limiteAtual > 0 ? (utilizado / limiteAtual * 100) : 0;

    // Obtém histórico de compras do cliente
    const comprasCliente = sales.filter(s => s.clientId === clientId);
    const totalCompras = comprasCliente.reduce((sum, venda) => sum + venda.total, 0);
    const mediaCompras = comprasCliente.length > 0 ? totalCompras / comprasCliente.length : 0;

    // Obtém histórico de alterações de limite
    const historicoLimite = limiteManager ? limiteManager.getHistoricoLimite(clientId) : [];

    form.innerHTML = `
        <div class="limite-management">
            <div class="limite-current">
                <h4>Situação Atual do Limite</h4>
                <div class="limite-stats">
                    <div class="stat-box">
                        <span class="stat-label">Limite Atual</span>
                        <span class="stat-value">R$ ${limiteAtual.toFixed(2)}</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Utilizado</span>
                        <span class="stat-value ${percentual >= 80 ? 'text-warning' : ''}">
                            R$ ${utilizado.toFixed(2)}
                        </span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Disponível</span>
                        <span class="stat-value">R$ ${disponivel.toFixed(2)}</span>
                    </div>
                    <div class="stat-box">
                        <span class="stat-label">Utilização</span>
                        <span class="stat-value ${percentual >= 90 ? 'text-danger' : percentual >= 80 ? 'text-warning' : ''}">
                            ${percentual.toFixed(1)}%
                        </span>
                    </div>
                </div>
                
                <div class="limite-progress-container">
                    <div class="limite-progress-bar">
                        <div class="progress-fill" style="width: ${Math.min(percentual, 100)}%"></div>
                    </div>
                    <div class="progress-markers">
                        <span class="marker" style="left: 80%">80%</span>
                        <span class="marker" style="left: 90%">90%</span>
                        <span class="marker" style="left: 100%">100%</span>
                    </div>
                </div>
            </div>
            
            <div class="form-group">
                <label for="novo-limite">Novo Limite (R$)</label>
                <input type="number" id="novo-limite" class="form-control" step="0.01" min="0" value="${limiteAtual.toFixed(2)}">
            </div>
            
            <div class="form-group">
                <label for="limite-info">Informações do Cliente</label>
                <div class="info-box">
                    <p><strong>Total em Compras:</strong> R$ ${totalCompras.toFixed(2)}</p>
                    <p><strong>Número de Compras:</strong> ${comprasCliente.length}</p>
                    <p><strong>Ticket Médio:</strong> R$ ${mediaCompras.toFixed(2)}</p>
                    <p><strong>Sugestão de Limite:</strong> R$ ${(mediaCompras * 3).toFixed(2)} (3x ticket médio)</p>
                </div>
            </div>
            
            ${historicoLimite.length > 0 ? `
                <div class="form-group">
                    <label>Histórico de Alterações</label>
                    <div class="historico-box">
                        ${historicoLimite.slice(0, 5).map(alteracao => `
                            <div class="historico-item">
                                <span>${new Date(alteracao.data).toLocaleDateString('pt-BR')}</span>
                                <span>De R$ ${alteracao.limite_antigo.toFixed(2)} para R$ ${alteracao.limite_novo.toFixed(2)}</span>
                                <span>por ${alteracao.usuario}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
            
            <div class="form-actions">
                <button type="button" class="btn btn-secondary" id="reiniciar-limite-btn">
                    <i class="fas fa-redo"></i> Reiniciar Limite (Zerar Utilizado)
                </button>
                <button type="button" class="btn btn-primary" id="salvar-limite-btn">
                    <i class="fas fa-save"></i> Salvar Novo Limite
                </button>
            </div>
        </div>
    `;

    modal.classList.add('active');

    // Event listeners
    document.getElementById('salvar-limite-btn').addEventListener('click', () => {
        const novoLimite = parseFloat(document.getElementById('novo-limite').value);

        if (isNaN(novoLimite) || novoLimite < 0) {
            alert('Por favor, informe um valor válido para o limite.');
            return;
        }

        if (limiteManager.definirLimite(clientId, novoLimite)) {
            window.app?.showToast('Limite atualizado com sucesso!', 'success');
            loadClients();
            updateDashboard();
            modal.classList.remove('active');
        } else {
            alert('Erro ao atualizar limite.');
        }
    });

    document.getElementById('reiniciar-limite-btn').addEventListener('click', () => {
        if (confirm('Deseja realmente reiniciar o limite deste cliente? Isso zerará o valor utilizado.')) {
            if (limiteManager.reiniciarLimite(clientId)) {
                window.app?.showToast('Limite reiniciado com sucesso!', 'success');
                loadClients();
                updateDashboard();
                modal.classList.remove('active');
            } else {
                alert('Erro ao reiniciar limite.');
            }
        }
    });
}

// 7. FUNÇÃO PARA IMPRIMIR COMPROVANTE DE VENDA
function imprimirComprovante(saleData) {
    // Criar um novo documento HTML para impressão
    const printWindow = window.open('', '_blank');

    const dataVenda = new Date(saleData.date);
    const dataFormatada = dataVenda.toLocaleDateString('pt-BR');
    const horaFormatada = dataVenda.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    // Gerar lista de produtos reais da venda
    let produtosHTML = '';
    let subtotalTotal = 0;

    if (saleData.saleItems && saleData.saleItems.length > 0) {
        // Usar os produtos reais da venda
        saleData.saleItems.forEach(item => {
            const itemSubtotal = item.quantity * item.price;
            subtotalTotal += itemSubtotal;

            produtosHTML += `
                <tr>
                    <td>${item.productName}</td>
                    <td>${item.quantity}</td>
                    <td>R$ ${item.price.toFixed(2).replace('.', ',')}</td>
                    <td>R$ ${itemSubtotal.toFixed(2).replace('.', ',')}</td>
                </tr>
            `;
        });
    } else {
        // Se não houver saleItems, criar uma representação básica
        produtosHTML = `
            <tr>
                <td>Produtos da venda (detalhes não disponíveis)</td>
                <td>${saleData.items}</td>
                <td>-</td>
                <td>R$ ${saleData.total.toFixed(2).replace('.', ',')}</td>
            </tr>
        `;
        subtotalTotal = saleData.total;
    }

    const totalVenda = subtotalTotal;

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Comprovante de Venda - ${saleData.code}</title>
            <style>
                * {
                    margin: 0;
                    padding: 0;
                    box-sizing: border-box;
                    font-family: 'Arial', sans-serif;
                }
                
                body {
                    padding: 20px;
                    background: white;
                    color: #333;
                    max-width: 800px;
                    margin: 0 auto;
                }
                
                .comprovante {
                    border: 2px solid #000;
                    padding: 25px;
                    background: white;
                    box-shadow: 0 0 15px rgba(0,0,0,0.1);
                }
                
                .header {
                    text-align: center;
                    margin-bottom: 25px;
                    border-bottom: 2px solid #000;
                    padding-bottom: 15px;
                }
                
                .logo {
                    font-size: 24px;
                    font-weight: bold;
                    color: #2c3e50;
                    margin-bottom: 5px;
                }
                
                .titulo {
                    font-size: 18px;
                    font-weight: bold;
                    margin: 15px 0;
                    color: #2c3e50;
                }
                
                .info-section {
                    margin: 20px 0;
                }
                
                .info-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 15px;
                    margin-bottom: 20px;
                }
                
                .info-item {
                    margin-bottom: 10px;
                }
                
                .info-label {
                    font-weight: bold;
                    color: #555;
                    margin-bottom: 3px;
                    font-size: 13px;
                }
                
                .info-value {
                    font-size: 14px;
                }
                
                .table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 25px 0;
                }
                
                .table th {
                    background-color: #f8f9fa;
                    border: 1px solid #dee2e6;
                    padding: 10px;
                    text-align: left;
                    font-weight: bold;
                    font-size: 13px;
                }
                
                .table td {
                    border: 1px solid #dee2e6;
                    padding: 10px;
                    font-size: 13px;
                }
                
                .total-section {
                    margin-top: 25px;
                    padding-top: 15px;
                    border-top: 2px solid #000;
                }
                
                .total-row {
                    display: flex;
                    justify-content: space-between;
                    margin: 8px 0;
                    font-size: 14px;
                    font-weight: bold;
                }
                
                .total-geral {
                    font-size: 20px;
                    font-weight: bold;
                    color: #2c3e50;
                    margin-top: 15px;
                    padding-top: 10px;
                    border-top: 3px solid #000;
                }
                
                .footer {
                    margin-top: 30px;
                    text-align: center;
                    font-size: 11px;
                    color: #666;
                    border-top: 1px solid #ccc;
                    padding-top: 15px;
                }
                
                .barcode {
                    text-align: center;
                    margin: 20px 0;
                    font-family: 'Barcode', monospace;
                    font-size: 36px;
                    letter-spacing: 3px;
                }
                
                @media print {
                    body {
                        padding: 0;
                    }
                    
                    .comprovante {
                        border: none;
                        box-shadow: none;
                    }
                    
                    .no-print {
                        display: none !important;
                    }
                }
                
                .print-controls {
                    margin-top: 20px;
                    text-align: center;
                    padding: 15px;
                    background: #f8f9fa;
                    border-radius: 5px;
                }
                
                .btn-print {
                    background: #3498db;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 14px;
                    margin-right: 10px;
                }
                
                .btn-close {
                    background: #95a5a6;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 14px;
                }
                
                .status-badge {
                    display: inline-block;
                    padding: 4px 8px;
                    border-radius: 3px;
                    font-size: 12px;
                    font-weight: bold;
                }
                
                .status-completed {
                    background: #d4edda;
                    color: #155724;
                }
                
                .status-pending {
                    background: #fff3cd;
                    color: #856404;
                }
                
                @media (max-width: 600px) {
                    .info-grid {
                        grid-template-columns: 1fr;
                    }
                    
                    .comprovante {
                        padding: 15px;
                    }
                    
                    .table th, .table td {
                        padding: 6px;
                        font-size: 12px;
                    }
                }
            </style>
        </head>
        <body>
            <div class="comprovante">
                <div class="header">
                    <div class="logo">🏪 SMART TECNOLOGIA DISTRIBUIDORA</div>
                    <div style="font-size: 12px; color: #666;">Vendas Lojista</div>
                    <div style="margin-top: 10px; font-size: 11px;">
                        Av.Salomão Carneiro de Almeida, 1061 - Centro<br>
                        Curitibanos/SC - CEP: 89520-000<br>
                        CNPJ: 30.101.501/0001-25
                    </div>
                </div>
                
                <div class="titulo">COMPROVANTE DE VENDA</div>
                
                <div class="info-grid">
                    <div class="info-item">
                        <div class="info-label">NÚMERO DA VENDA</div>
                        <div class="info-value">${saleData.code}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">DATA E HORA</div>
                        <div class="info-value">${dataFormatada} ${horaFormatada}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">CLIENTE</div>
                        <div class="info-value">${saleData.clientName}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">STATUS</div>
                        <div class="info-value">
                            <span class="status-badge ${saleData.status === 'completed' ? 'status-completed' : 'status-pending'}">
                                ${saleData.status === 'completed' ? 'CONCLUÍDA' : 'PENDENTE'}
                            </span>
                        </div>
                    </div>
                </div>
                
                <table class="table">
                    <thead>
                        <tr>
                            <th>PRODUTO</th>
                            <th>QUANTIDADE</th>
                            <th>PREÇO UNIT.</th>
                            <th>SUBTOTAL</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${produtosHTML}
                        <tr>
                            <td colspan="3" style="text-align: right; font-weight: bold;">Total de Itens:</td>
                            <td>${saleData.items} unidades</td>
                        </tr>
                    </tbody>
                </table>
                
                <div class="total-section">
                    <div class="total-row">
                        <span>TOTAL:</span>
                        <span>R$ ${totalVenda.toFixed(2).replace('.', ',')}</span>
                    </div>
                </div>
                
                
                <div class="footer">
                    <p>Este comprovante não tem valor fiscal. Guarde-o para eventuais trocas.</p>
                    <p>Venda realizada via Sistema de Cadastro Avançado</p>
                    <p>ID do Sistema: ${Date.now()}</p>
                    <p>Impresso em: ${new Date().toLocaleString('pt-BR')}</p>
                </div>
            </div>
            
            <div class="print-controls no-print">
                <button class="btn-print" onclick="window.print()">
                    <i class="fas fa-print"></i> IMPRIMIR COMPROVANTE
                </button>
                <button class="btn-close" onclick="window.close()">
                    <i class="fas fa-times"></i> FECHAR
                </button>
            </div>
            
            <script>
                // Auto-print após carregamento
                window.onload = function() {
                    setTimeout(function() {
                        window.print();
                    }, 500);
                };
                
                // Fechar janela após impressão (em alguns navegadores)
                window.onafterprint = function() {
                    setTimeout(function() {
                        window.close();
                    }, 1000);
                };
            </script>
        </body>
        </html>
    `);

    printWindow.document.close();
}

// 7.1. FUNÇÃO PARA IMPRIMIR COMPROVANTE DE DEVOLUÇÃO (NOVO)
function imprimirComprovanteDevolucao(returnData) {
    const printWindow = window.open('', '_blank');

    const dataDevolucao = new Date(returnData.date);
    const dataFormatada = dataDevolucao.toLocaleDateString('pt-BR');
    const horaFormatada = dataDevolucao.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    // Gerar lista de produtos devolvidos
    let produtosHTML = '';
    let subtotalTotal = 0;

    if (returnData.returnItems && returnData.returnItems.length > 0) {
        returnData.returnItems.forEach(item => {
            const itemSubtotal = item.quantity * item.price;
            subtotalTotal += itemSubtotal;

            produtosHTML += `
                <tr>
                    <td>${item.productName}</td>
                    <td>${item.quantity}</td>
                    <td>R$ ${item.price.toFixed(2).replace('.', ',')}</td>
                    <td>R$ ${itemSubtotal.toFixed(2).replace('.', ',')}</td>
                </tr>
            `;
        });
    }

    const totalDevolucao = subtotalTotal;

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Comprovante de Devolução - ${returnData.code}</title>
            <style>
                * {
                    margin: 0;
                    padding: 0;
                    box-sizing: border-box;
                    font-family: 'Arial', sans-serif;
                }
                
                body {
                    padding: 20px;
                    background: white;
                    color: #333;
                    max-width: 800px;
                    margin: 0 auto;
                }
                
                .comprovante {
                    border: 2px solid #3498db;
                    padding: 25px;
                    background: white;
                    box-shadow: 0 0 15px rgba(52, 152, 219, 0.1);
                }
                
                .header {
                    text-align: center;
                    margin-bottom: 25px;
                    border-bottom: 2px solid #3498db;
                    padding-bottom: 15px;
                }
                
                .logo {
                    font-size: 24px;
                    font-weight: bold;
                    color: #2c3e50;
                    margin-bottom: 5px;
                }
                
                .titulo {
                    font-size: 18px;
                    font-weight: bold;
                    margin: 15px 0;
                    color: #3498db;
                }
                
                .info-section {
                    margin: 20px 0;
                }
                
                .info-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 15px;
                    margin-bottom: 20px;
                }
                
                .info-item {
                    margin-bottom: 10px;
                }
                
                .info-label {
                    font-weight: bold;
                    color: #555;
                    margin-bottom: 3px;
                    font-size: 13px;
                }
                
                .info-value {
                    font-size: 14px;
                }
                
                .table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 25px 0;
                }
                
                .table th {
                    background-color: #e8f4fc;
                    border: 1px solid #3498db;
                    padding: 10px;
                    text-align: left;
                    font-weight: bold;
                    font-size: 13px;
                    color: #2c3e50;
                }
                
                .table td {
                    border: 1px solid #3498db;
                    padding: 10px;
                    font-size: 13px;
                }
                
                .total-section {
                    margin-top: 25px;
                    padding-top: 15px;
                    border-top: 2px solid #3498db;
                }
                
                .total-row {
                    display: flex;
                    justify-content: space-between;
                    margin: 8px 0;
                    font-size: 14px;
                    font-weight: bold;
                }
                
                .total-geral {
                    font-size: 20px;
                    font-weight: bold;
                    color: #3498db;
                    margin-top: 15px;
                    padding-top: 10px;
                    border-top: 3px solid #3498db;
                }
                
                .reason-box {
                    background: #f8f9fa;
                    padding: 15px;
                    border-radius: 5px;
                    border: 1px solid #dee2e6;
                    margin: 15px 0;
                    font-size: 14px;
                }
                
                .footer {
                    margin-top: 30px;
                    text-align: center;
                    font-size: 11px;
                    color: #666;
                    border-top: 1px solid #3498db;
                    padding-top: 15px;
                }
                
                .status-badge {
                    display: inline-block;
                    padding: 4px 8px;
                    border-radius: 3px;
                    font-size: 12px;
                    font-weight: bold;
                }
                
                .status-completed {
                    background: #d4edda;
                    color: #155724;
                }
                
                .status-pending {
                    background: #fff3cd;
                    color: #856404;
                }
                
                .print-controls {
                    margin-top: 20px;
                    text-align: center;
                    padding: 15px;
                    background: #f8f9fa;
                    border-radius: 5px;
                }
                
                .btn-print {
                    background: #3498db;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 14px;
                    margin-right: 10px;
                }
                
                .btn-close {
                    background: #95a5a6;
                    color: white;
                    border: none;
                    padding: 10px 20px;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 14px;
                }
                
                @media print {
                    body {
                        padding: 0;
                    }
                    
                    .comprovante {
                        border: none;
                        box-shadow: none;
                    }
                    
                    .no-print {
                        display: none !important;
                    }
                }
                
                @media (max-width: 600px) {
                    .info-grid {
                        grid-template-columns: 1fr;
                    }
                    
                    .comprovante {
                        padding: 15px;
                    }
                    
                    .table th, .table td {
                        padding: 6px;
                        font-size: 12px;
                    }
                }
            </style>
        </head>
        <body>
            <div class="comprovante">
                <div class="header">
                    <div class="logo">🏪 SMART TECNOLOGIA DISTRIBUIDORA</div>
                    <div style="font-size: 12px; color: #666;">Devoluções Lojista</div>
                    <div style="margin-top: 10px; font-size: 11px;">
                        Av.Salomão Carneiro de Almeida, 1061 - Centro<br>
                        Curitibanos/SC - CEP: 89520-000<br>
                        CNPJ: 30.101.501/0001-25
                    </div>
                </div>
                
                <div class="titulo">COMPROVANTE DE DEVOLUÇÃO</div>
                
                <div class="info-grid">
                    <div class="info-item">
                        <div class="info-label">NÚMERO DA DEVOLUÇÃO</div>
                        <div class="info-value">${returnData.code}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">VENDA ORIGINAL</div>
                        <div class="info-value">${returnData.saleCode}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">DATA E HORA</div>
                        <div class="info-value">${dataFormatada} ${horaFormatada}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">CLIENTE</div>
                        <div class="info-value">${returnData.clientName}</div>
                    </div>
                    
                    <div class="info-item">
                        <div class="info-label">STATUS</div>
                        <div class="info-value">
                            <span class="status-badge ${returnData.status === 'completed' ? 'status-completed' : 'status-pending'}">
                                ${returnData.status === 'completed' ? 'CONCLUÍDA' : 'PENDENTE'}
                            </span>
                        </div>
                    </div>
                </div>
                
                <div class="reason-box">
                    <strong>Motivo da Devolução:</strong><br>
                    ${returnData.reason || 'Não informado'}
                </div>
                
                <table class="table">
                    <thead>
                        <tr>
                            <th>PRODUTO DEVOLVIDO</th>
                            <th>QUANTIDADE</th>
                            <th>PREÇO UNIT.</th>
                            <th>VALOR DEVOLVIDO</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${produtosHTML}
                        <tr>
                            <td colspan="3" style="text-align: right; font-weight: bold;">Total de Itens Devolvidos:</td>
                            <td>${returnData.items} unidades</td>
                        </tr>
                    </tbody>
                </table>
                
                <div class="total-section">
                    <div class="total-row">
                        <span>VALOR TOTAL DEVOLVIDO:</span>
                        <span>R$ ${totalDevolucao.toFixed(2).replace('.', ',')}</span>
                    </div>
                </div>
                
                <div class="footer">
                    <p>Este comprovante serve como registro de devolução e estorno de valores.</p>
                    <p>Devolução registrada via Sistema de Cadastro Avançado</p>
                    <p>ID do Sistema: ${Date.now()}</p>
                    <p>Impresso em: ${new Date().toLocaleString('pt-BR')}</p>
                </div>
            </div>
            
            <div class="print-controls no-print">
                <button class="btn-print" onclick="window.print()">
                    <i class="fas fa-print"></i> IMPRIMIR COMPROVANTE
                </button>
                <button class="btn-close" onclick="window.close()">
                    <i class="fas fa-times"></i> FECHAR
                </button>
            </div>
            
            <script>
                // Auto-print após carregamento
                window.onload = function() {
                    setTimeout(function() {
                        window.print();
                    }, 500);
                };
                
                // Fechar janela após impressão
                window.onafterprint = function() {
                    setTimeout(function() {
                        window.close();
                    }, 1000);
                };
            </script>
        </body>
        </html>
    `);

    printWindow.document.close();
}

// 8. SISTEMA DE BUSCA
function initSearchEvents() {
    const searchClient = document.getElementById('search-client');
    if (searchClient) {
        searchClient.addEventListener('input', function () {
            const searchTerm = this.value.toLowerCase();
            const rows = document.querySelectorAll('#client-table-body tr');

            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(searchTerm) ? '' : 'none';
            });
        });
    }

    const searchProduct = document.getElementById('search-product');
    if (searchProduct) {
        searchProduct.addEventListener('input', function () {
            const searchTerm = this.value.toLowerCase();
            const rows = document.querySelectorAll('#product-table-body tr');

            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(searchTerm) ? '' : 'none';
            });
        });
    }

    const searchSale = document.getElementById('search-sale');
    if (searchSale) {
        searchSale.addEventListener('input', function () {
            const searchTerm = this.value.toLowerCase();
            const rows = document.querySelectorAll('#sale-table-body tr');

            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(searchTerm) ? '' : 'none';
            });
        });
    }

    const searchReturn = document.getElementById('search-return');
    if (searchReturn) {
        searchReturn.addEventListener('input', function () {
            const searchTerm = this.value.toLowerCase();
            const rows = document.querySelectorAll('#return-table-body tr');

            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(searchTerm) ? '' : 'none';
            });
        });
    }
}

// 9. MODAL (CADASTRO/EDIÇÃO) - ATUALIZADO
function initModal() {
    const modal = document.getElementById('modal');
    const closeBtn = document.querySelector('.close');
    const cancelBtn = document.getElementById('cancel-btn');

    if (!modal || !closeBtn || !cancelBtn) return;

    closeBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    cancelBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });

    const saveBtn = document.getElementById('save-btn');
    if (saveBtn) {
        saveBtn.addEventListener('click', saveForm);
    }
}

function openModal(type, id = null, saleId = null) {
    const modal = document.getElementById('modal');
    const modalTitle = document.getElementById('modal-title');
    const form = document.getElementById('modal-form');

    if (!modal || !modalTitle || !form) return;

    form.innerHTML = '';

    let isEdit = id !== null;

    if (type === 'client') {
        modalTitle.textContent = isEdit ? 'Editar Cliente' : 'Cadastrar Cliente';
        setupClientForm(form, id);
    } else if (type === 'product') {
        modalTitle.textContent = isEdit ? 'Editar Produto' : 'Cadastrar Produto';
        setupProductForm(form, id);
    } else if (type === 'sale') {
        modalTitle.textContent = isEdit ? 'Editar Venda' : 'Nova Venda';
        setupSaleForm(form, id);
    } else if (type === 'return') {
        modalTitle.textContent = isEdit ? 'Editar Devolução' : 'Nova Devolução';
        setupReturnForm(form, id, saleId);
    }

    form.setAttribute('data-type', type);
    form.setAttribute('data-id', id || '');

    modal.classList.add('active');
}

function setupClientForm(form, id) {
    let client = null;
    if (id) {
        client = clients.find(c => c.id === id);
    }

    // Garante que os campos de limite existam
    if (client) {
        client.limite = client.limite || 0;
        client.limite_utilizado = client.limite_utilizado || 0;
        client.limite_disponivel = client.limite_disponivel || (client.limite - (client.limite_utilizado || 0));
    }

    const percentual = client && client.limite > 0 ?
        ((client.limite_utilizado || 0) / client.limite * 100) : 0;

    form.innerHTML = `
        <div class="form-group">
            <label for="client-name">Nome Completo *</label>
            <input type="text" id="client-name" class="form-control" value="${client ? client.name : ''}" required>
        </div>
        
        <div class="form-row">
            <div class="form-group">
                <label for="client-email">Email *</label>
                <input type="email" id="client-email" class="form-control" value="${client ? client.email : ''}" required>
            </div>
            
            <div class="form-group">
                <label for="client-phone">Telefone *</label>
                <input type="text" id="client-phone" class="form-control" value="${client ? client.phone : ''}" required>
            </div>
        </div>
        
        <div class="form-row">
            <div class="form-group">
                <label for="client-city">Cidade *</label>
                <input type="text" id="client-city" class="form-control" value="${client ? client.city : ''}" required>
            </div>
            
            <div class="form-group">
                <label for="client-limite">Limite de Crédito (R$)</label>
                <input type="number" id="client-limite" class="form-control" step="0.01" min="0" 
                       value="${client ? client.limite.toFixed(2) : '0.00'}" 
                       placeholder="0.00 para sem limite">
            </div>
        </div>
        
        ${client && client.limite > 0 ? `
            <div class="limite-info">
                <div class="limite-status">
                    <div class="limite-bar">
                        <div class="limite-progress" style="width: ${percentual.toFixed(0)}%"></div>
                    </div>
                    <div class="limite-details">
                        <span>Utilizado: R$ ${(client.limite_utilizado || 0).toFixed(2)}</span>
                        <span>Disponível: R$ ${(client.limite_disponivel || client.limite).toFixed(2)}</span>
                        <span>Total: R$ ${client.limite.toFixed(2)}</span>
                        <span>Utilização: ${percentual.toFixed(1)}%</span>
                    </div>
                </div>
            </div>
        ` : ''}
    `;
}

function setupProductForm(form, id) {
    let product = null;
    if (id) {
        product = products.find(p => p.id === id);
    }

    form.innerHTML = `
        <div class="form-group">
            <label for="product-name">Nome do Produto *</label>
            <input type="text" id="product-name" class="form-control" value="${product ? product.name : ''}" required>
        </div>
        
        <div class="form-row">
            <div class="form-group">
                <label for="product-code">Código *</label>
                <input type="text" id="product-code" class="form-control" value="${product ? product.code : ''}" required>
            </div>
            
            <div class="form-group">
                <label for="product-category">Categoria *</label>
                <select id="product-category" class="form-control" required>
                    <option value="">Selecione...</option>
                    <option value="Eletrônicos" ${product && product.category === 'Eletrônicos' ? 'selected' : ''}>Eletrônicos</option>
                    <option value="Periféricos" ${product && product.category === 'Periféricos' ? 'selected' : ''}>Periféricos</option>
                    <option value="Móveis" ${product && product.category === 'Móveis' ? 'selected' : ''}>Móveis</option>
                    <option value="Informática" ${product && product.category === 'Informática' ? 'selected' : ''}>Informática</option>
                    <option value="Outros" ${product && product.category === 'Outros' ? 'selected' : ''}>Outros</option>
                </select>
            </div>
        </div>
        
        <div class="form-row">
            <div class="form-group">
                <label for="product-price">Preço (R$) *</label>
                <input type="number" id="product-price" class="form-control" step="0.01" min="0" value="${product ? product.price : ''}" required>
            </div>
            
            <div class="form-group">
                <label for="product-stock">Estoque *</label>
                <input type="number" id="product-stock" class="form-control" min="0" value="${product ? product.stock : ''}" required>
            </div>
        </div>
        
        <div class="form-group">
            <label for="product-status">Status *</label>
            <select id="product-status" class="form-control" required>
                <option value="active" ${product && product.status === 'active' ? 'selected' : ''}>Ativo</option>
                <option value="inactive" ${product && product.status === 'inactive' ? 'selected' : ''}>Inativo</option>
            </select>
        </div>
    `;
}

function setupSaleForm(form, id) {
    let sale = null;
    if (id) {
        sale = sales.find(s => s.id === id);
    }

    let clientOptions = '<option value="">Selecione um cliente...</option>';
    clients.forEach(client => {
        const disponivel = client.limite_disponivel || (client.limite || 0);
        const temLimite = client.limite && client.limite > 0;
        const statusLimite = temLimite ? ` (R$ ${disponivel.toFixed(2)} disp.)` : ' (Sem limite)';

        clientOptions += `<option value="${client.id}" ${sale && sale.clientId === client.id ? 'selected' : ''}>${client.name}${statusLimite}</option>`;
    });

    let productOptions = '<option value="">Selecione um produto...</option>';
    products.forEach(product => {
        if (product.status === 'active') {
            productOptions += `<option value="${product.id}" data-price="${product.price}">${product.name} - R$ ${product.price.toFixed(2)} (Estoque: ${product.stock})</option>`;
        }
    });

    form.innerHTML = `
        <div class="form-group">
            <label for="sale-client">Cliente *</label>
            <select id="sale-client" class="form-control" required>
                ${clientOptions}
            </select>
        </div>
        
        <div class="form-group">
            <label for="sale-date">Data da Venda *</label>
            <input type="date" id="sale-date" class="form-control" value="${sale ? sale.date : new Date().toISOString().split('T')[0]}" required>
        </div>
        
        <div class="form-group">
            <div class="search-product-box">
                <label>Adicionar Produto por Código</label>
                <div class="input-group">
                    <input type="text" id="product-code-input" class="form-control" placeholder="Digite o código do produto...">
                    <button type="button" class="btn btn-secondary" id="search-product-by-code">
                        <i class="fas fa-search"></i> Buscar
                    </button>
                </div>
                <small class="form-text text-muted">Digite o código do produto e pressione Enter ou clique em Buscar</small>
                <div id="product-search-results" style="display: none;"></div>
            </div>
        </div>
        
        <div class="form-group">
            <label>Produtos da Venda</label>
            <div class="sale-items" id="sale-items">
                ${sale && sale.saleItems ?
                    sale.saleItems.map(item => `
                        <div class="sale-item">
                            <div class="form-row">
                                <div class="form-group">
                                    <select class="form-control product-select">
                                        ${productOptions}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <input type="number" class="form-control quantity" placeholder="Quantidade" min="1" value="${item.quantity}">
                                </div>
                                <div class="form-group">
                                    <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
                                </div>
                            </div>
                        </div>
                    `).join('') :
                    `<div class="sale-item">
                        <div class="form-row">
                            <div class="form-group">
                                <select class="form-control product-select">
                                    ${productOptions}
                                </select>
                            </div>
                            <div class="form-group">
                                <input type="number" class="form-control quantity" placeholder="Quantidade" min="1" value="1">
                            </div>
                            <div class="form-group">
                                <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
                            </div>
                        </div>
                    </div>`
                }
            </div>
            <button type="button" class="btn btn-secondary" id="add-item-btn"><i class="fas fa-plus"></i> Adicionar Produto</button>
        </div>
        
        <div class="form-group">
            <label for="sale-status">Status *</label>
            <select id="sale-status" class="form-control" required>
                <option value="pending" ${sale && sale.status === 'pending' ? 'selected' : ''}>Pendente</option>
                <option value="completed" ${sale && sale.status === 'completed' ? 'selected' : ''}>Concluída</option>
            </select>
        </div>
        
        <div class="form-group">
            <label>Total da Venda: <span id="sale-total">R$ ${sale ? sale.total.toFixed(2) : '0,00'}</span></label>
            <div id="limite-info" style="display: none; margin-top: 10px; padding: 10px; border-radius: 5px; background: #f8f9fa;"></div>
        </div>
    `;

    // Event listener para verificar limite quando cliente for selecionado
    const clienteSelect = document.getElementById('sale-client');
    if (clienteSelect) {
        clienteSelect.addEventListener('change', function () {
            verificarLimiteCliente();
        });
    }

    // Event listener para buscar produto por código
    const searchProductBtn = document.getElementById('search-product-by-code');
    const productCodeInput = document.getElementById('product-code-input');
    
    if (searchProductBtn && productCodeInput) {
        // Buscar ao clicar no botão
        searchProductBtn.addEventListener('click', function() {
            buscarProdutoPorCodigo();
        });
        
        // Buscar ao pressionar Enter
        productCodeInput.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                buscarProdutoPorCodigo();
            }
        });
    }

    // Event listener para adicionar item
    const addItemBtn = document.getElementById('add-item-btn');
    if (addItemBtn) {
        addItemBtn.addEventListener('click', function () {
            addSaleItem();
            verificarLimiteCliente();
        });
    }

    // Configurar eventos para produtos selecionados se for edição
    if (sale && sale.saleItems) {
        setTimeout(() => {
            sale.saleItems.forEach((item, index) => {
                const productSelect = document.querySelectorAll('.product-select')[index];
                if (productSelect && item.productId) {
                    productSelect.value = item.productId;
                }
            });
            calculateSaleTotal();
            verificarLimiteCliente();
        }, 100);
    }

    // Event listeners para remover itens
    setTimeout(() => {
        document.querySelectorAll('.remove-item').forEach(btn => {
            btn.addEventListener('click', function () {
                this.closest('.sale-item').remove();
                calculateSaleTotal();
                verificarLimiteCliente();
            });
        });

        // Event listeners para mudanças nos produtos/quantidades
        document.querySelectorAll('.product-select, .quantity').forEach(input => {
            input.addEventListener('change', function () {
                calculateSaleTotal();
                verificarLimiteCliente();
            });
        });
    }, 100);

    if (!sale) {
        calculateSaleTotal();
        verificarLimiteCliente();
    }
}

// 9.1. FUNÇÃO PARA CONFIGURAR FORMULÁRIO DE DEVOLUÇÃO (NOVO)
function setupReturnForm(form, id, saleId = null) {
    let returnItem = null;
    if (id) {
        returnItem = returns.find(r => r.id === id);
    }

    // Obter vendas do cliente para seleção
    let saleOptions = '<option value="">Selecione uma venda...</option>';
    sales.forEach(sale => {
        if (sale.status === 'completed') {
            saleOptions += `<option value="${sale.id}" 
                data-client="${sale.clientId}" 
                data-client-name="${sale.clientName}"
                ${(saleId && sale.id === saleId) ? 'selected' : ''}>
                ${sale.code} - ${sale.clientName} - ${new Date(sale.date).toLocaleDateString('pt-BR')} - R$ ${sale.total.toFixed(2)}
            </option>`;
        }
    });

    // Obter razões para devolução
    const reasons = [
        "Produto com defeito",
        "Produto não atendeu às expectativas",
        "Produto errado enviado",
        "Arrependimento da compra",
        "Trocado por outro produto",
        "Outro motivo"
    ];

    let reasonOptions = reasons.map(reason => 
        `<option value="${reason}" ${returnItem && returnItem.reason === reason ? 'selected' : ''}>${reason}</option>`
    ).join('');

    form.innerHTML = `
        <div class="form-group">
            <label for="return-sale">Venda para Devolução *</label>
            <select id="return-sale" class="form-control" required>
                ${saleOptions}
            </select>
        </div>
        
        <div class="form-group" id="client-info" style="display: none;">
            <label>Cliente:</label>
            <p id="client-name-display"></p>
        </div>
        
        <div class="form-group">
            <label for="return-date">Data da Devolução *</label>
            <input type="date" id="return-date" class="form-control" 
                   value="${returnItem ? returnItem.date : new Date().toISOString().split('T')[0]}" required>
        </div>
        
        <div class="form-group">
            <label>Produtos para Devolver</label>
            <div class="return-items" id="return-items">
                ${returnItem && returnItem.returnItems ? 
                    returnItem.returnItems.map(item => `
                        <div class="return-item">
                            <div class="form-row">
                                <div class="form-group">
                                    <select class="form-control product-select">
                                        <option value="${item.productId}" selected>${item.productName}</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <input type="number" class="form-control quantity" placeholder="Quantidade" 
                                           min="1" max="${item.quantity}" value="${item.quantity}">
                                </div>
                                <div class="form-group">
                                    <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
                                </div>
                            </div>
                        </div>
                    `).join('') : 
                    '<div class="no-items">Selecione uma venda primeiro</div>'
                }
            </div>
        </div>
        
        <div class="form-group">
            <label for="return-reason">Motivo da Devolução *</label>
            <select id="return-reason" class="form-control" required>
                <option value="">Selecione um motivo...</option>
                ${reasonOptions}
                <option value="Outro">Outro (especificar)</option>
            </select>
        </div>
        
        <div class="form-group" id="custom-reason-group" style="display: none;">
            <label for="custom-reason">Especificar motivo:</label>
            <textarea id="custom-reason" class="form-control" rows="3" 
                      placeholder="Descreva o motivo da devolução...">${returnItem && returnItem.reason === 'Outro' ? returnItem.reason : ''}</textarea>
        </div>
        
        <div class="form-group">
            <label>Total da Devolução: <span id="return-total">R$ ${returnItem ? returnItem.total.toFixed(2) : '0,00'}</span></label>
        </div>
        
        <div class="form-group">
            <label for="return-status">Status *</label>
            <select id="return-status" class="form-control" required>
                <option value="pending" ${returnItem && returnItem.status === 'pending' ? 'selected' : ''}>Pendente</option>
                <option value="completed" ${returnItem && returnItem.status === 'completed' ? 'selected' : ''}>Concluída</option>
            </select>
        </div>
        
        <div class="alert alert-info" id="return-info">
            <i class="fas fa-info-circle"></i>
            <strong>Atenção:</strong> Devoluções concluídas atualizarão automaticamente o estoque e reverterão o limite do cliente.
        </div>
    `;

    // Event listener para seleção de venda
    const saleSelect = document.getElementById('return-sale');
    saleSelect.addEventListener('change', function() {
        const selectedOption = this.options[this.selectedIndex];
        const clientId = selectedOption.getAttribute('data-client');
        const clientName = selectedOption.getAttribute('data-client-name');
        const selectedSaleId = this.value;

        // Mostrar informações do cliente
        const clientInfo = document.getElementById('client-info');
        const clientNameDisplay = document.getElementById('client-name-display');
        
        if (clientId && clientName) {
            clientInfo.style.display = 'block';
            clientNameDisplay.textContent = clientName;
        }

        // Carregar produtos da venda selecionada
        const sale = sales.find(s => s.id === parseInt(selectedSaleId));
        if (sale && sale.saleItems) {
            loadReturnItems(sale);
        }
    });

    // Event listener para motivo personalizado
    const reasonSelect = document.getElementById('return-reason');
    reasonSelect.addEventListener('change', function() {
        const customReasonGroup = document.getElementById('custom-reason-group');
        if (this.value === 'Outro') {
            customReasonGroup.style.display = 'block';
        } else {
            customReasonGroup.style.display = 'none';
        }
    });

    // Carregar produtos se já houver uma venda selecionada
    if (saleId) {
        const sale = sales.find(s => s.id === saleId);
        if (sale) {
            setTimeout(() => {
                loadReturnItems(sale);
            }, 100);
        }
    }
}

// Função para carregar itens da venda para devolução
function loadReturnItems(sale) {
    const itemsContainer = document.getElementById('return-items');
    itemsContainer.innerHTML = '';

    if (sale.saleItems && sale.saleItems.length > 0) {
        sale.saleItems.forEach(item => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'return-item';
            
            // Verificar se o produto ainda existe
            const product = products.find(p => p.id === item.productId);
            const productName = product ? product.name : item.productName;
            
            itemDiv.innerHTML = `
                <div class="form-row">
                    <div class="form-group">
                        <select class="form-control product-select" disabled>
                            <option value="${item.productId}" selected>${productName}</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <input type="number" class="form-control quantity" placeholder="Quantidade" 
                               min="1" max="${item.quantity}" value="1">
                    </div>
                    <div class="form-group">
                        <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
                    </div>
                </div>
            `;
            
            itemsContainer.appendChild(itemDiv);
            
            // Event listener para remover item
            itemDiv.querySelector('.remove-item').addEventListener('click', function () {
                this.closest('.return-item').remove();
                calculateReturnTotal();
            });
            
            // Event listener para quantidade
            itemDiv.querySelector('.quantity').addEventListener('change', function () {
                calculateReturnTotal();
            });
        });
        
        calculateReturnTotal();
    }
}

// Função para calcular total da devolução
function calculateReturnTotal() {
    const totalElement = document.getElementById('return-total');
    if (!totalElement) return { total: 0, items: 0 };

    let total = 0;
    let items = 0;

    document.querySelectorAll('.return-item').forEach(item => {
        const quantityInput = item.querySelector('.quantity');
        const productSelect = item.querySelector('.product-select');

        if (quantityInput.value && productSelect.value) {
            const productId = parseInt(productSelect.value);
            const quantity = parseInt(quantityInput.value);
            
            // Encontrar o produto na venda original para obter o preço
            const saleSelect = document.getElementById('return-sale');
            const saleId = parseInt(saleSelect.value);
            const sale = sales.find(s => s.id === saleId);
            
            if (sale && sale.saleItems) {
                const saleItem = sale.saleItems.find(i => i.productId === productId);
                if (saleItem) {
                    const itemTotal = saleItem.price * quantity;
                    total += itemTotal;
                    items += quantity;
                }
            }
        }
    });

    totalElement.textContent = `R$ ${total.toFixed(2)}`;
    return { total, items };
}

// Função para buscar produto por código (usada no formulário de venda)
function buscarProdutoPorCodigo() {
    const productCodeInput = document.getElementById('product-code-input');
    const searchResults = document.getElementById('product-search-results');
    
    if (!productCodeInput || !searchResults) return;
    
    const codigo = productCodeInput.value.trim().toUpperCase();
    
    if (codigo.length === 0) {
        searchResults.style.display = 'none';
        return;
    }
    
    // Buscar produtos que correspondam ao código
    const produtosEncontrados = products.filter(product => 
        product.code.toUpperCase().includes(codigo) && 
        product.status === 'active'
    );
    
    if (produtosEncontrados.length === 0) {
        searchResults.innerHTML = `
            <div class="alert alert-warning mt-2">
                <i class="fas fa-exclamation-triangle"></i>
                Nenhum produto encontrado com o código "${codigo}"
            </div>
        `;
        searchResults.style.display = 'block';
    } else if (produtosEncontrados.length === 1) {
        adicionarProdutoAVenda(produtosEncontrados[0]);
        productCodeInput.value = '';
        searchResults.style.display = 'none';
    } else {
        let resultadosHTML = '<div class="search-results-list mt-2"><h6>Selecione o produto desejado:</h6>';
        
        produtosEncontrados.forEach(produto => {
            const estoqueDisponivel = produto.stock > 0;
            const estoqueClass = estoqueDisponivel ? 'text-success' : 'text-danger';
            const estoqueText = estoqueDisponivel ? `${produto.stock} unidades` : 'ESGOTADO';
            
            resultadosHTML += `
                <div class="search-result-item" data-product-id="${produto.id}">
                    <div class="d-flex justify-content-between align-items-center">
                        <div>
                            <strong>${produto.code}</strong> - ${produto.name}
                            <br>
                            <small class="text-muted">${produto.category} | R$ ${produto.price.toFixed(2)}</small>
                        </div>
                        <div>
                            <span class="${estoqueClass}">${estoqueText}</span>
                            <button class="btn btn-sm btn-primary ml-2 add-product-btn" data-product-id="${produto.id}">
                                <i class="fas fa-plus"></i> Adicionar
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });
        
        resultadosHTML += '</div>';
        searchResults.innerHTML = resultadosHTML;
        searchResults.style.display = 'block';
        
        // Adicionar eventos para os botões de adicionar
        document.querySelectorAll('.add-product-btn').forEach(btn => {
            btn.addEventListener('click', function() {
                const productId = parseInt(this.getAttribute('data-product-id'));
                const produto = products.find(p => p.id === productId);
                if (produto) {
                    adicionarProdutoAVenda(produto);
                    productCodeInput.value = '';
                    searchResults.style.display = 'none';
                }
            });
        });
    }
}

// Função para adicionar produto à venda
function adicionarProdutoAVenda(produto) {
    const itemsContainer = document.getElementById('sale-items');
    
    // Verificar se produto já está na venda
    const existingItem = itemsContainer.querySelector(`.product-select[value="${produto.id}"]`);
    
    if (existingItem) {
        const quantityInput = existingItem.closest('.sale-item').querySelector('.quantity');
        const currentQuantity = parseInt(quantityInput.value) || 1;
        const maxQuantity = produto.stock || 999;
        
        if (currentQuantity < maxQuantity) {
            quantityInput.value = currentQuantity + 1;
            quantityInput.dispatchEvent(new Event('change'));
        } else {
            window.app?.showToast(`Estoque insuficiente para ${produto.name}. Máximo: ${maxQuantity} unidades`, 'warning');
        }
        return;
    }
    
    // Criar novo item
    let productOptions = '<option value="">Selecione um produto...</option>';
    products.forEach(product => {
        if (product.status === 'active') {
            const selected = product.id === produto.id ? 'selected' : '';
            productOptions += `<option value="${product.id}" data-price="${product.price}" ${selected}>
                ${product.name} - R$ ${product.price.toFixed(2)} (Estoque: ${product.stock})
            </option>`;
        }
    });
    
    const itemDiv = document.createElement('div');
    itemDiv.className = 'sale-item';
    itemDiv.innerHTML = `
        <div class="form-row">
            <div class="form-group">
                <select class="form-control product-select">
                    ${productOptions}
                </select>
            </div>
            <div class="form-group">
                <input type="number" class="form-control quantity" placeholder="Quantidade" min="1" value="1" max="${produto.stock || 999}">
            </div>
            <div class="form-group">
                <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
            </div>
        </div>
    `;
    
    itemsContainer.appendChild(itemDiv);
    
    // Configurar eventos
    itemDiv.querySelector('.remove-item').addEventListener('click', function() {
        this.closest('.sale-item').remove();
        calculateSaleTotal();
        verificarLimiteCliente();
    });
    
    itemDiv.querySelector('.product-select').addEventListener('change', function() {
        calculateSaleTotal();
        verificarLimiteCliente();
    });
    
    itemDiv.querySelector('.quantity').addEventListener('change', function() {
        const maxStock = produto.stock || 999;
        if (parseInt(this.value) > maxStock) {
            this.value = maxStock;
            window.app?.showToast(`Quantidade máxima: ${maxStock} unidades`, 'warning');
        }
        calculateSaleTotal();
        verificarLimiteCliente();
    });
    
    calculateSaleTotal();
    verificarLimiteCliente();
    window.app?.showToast(`Produto "${produto.name}" adicionado à venda`, 'success');
}

function addSaleItem() {
    const itemsContainer = document.getElementById('sale-items');
    
    let productOptions = '<option value="">Selecione um produto...</option>';
    products.forEach(product => {
        if (product.status === 'active') {
            productOptions += `<option value="${product.id}" data-price="${product.price}">${product.name} - R$ ${product.price.toFixed(2)} (Estoque: ${product.stock})</option>`;
        }
    });
    
    const itemDiv = document.createElement('div');
    itemDiv.className = 'sale-item';
    itemDiv.innerHTML = `
        <div class="form-row">
            <div class="form-group">
                <select class="form-control product-select">
                    ${productOptions}
                </select>
            </div>
            <div class="form-group">
                <input type="number" class="form-control quantity" placeholder="Quantidade" min="1" value="1">
            </div>
            <div class="form-group">
                <button type="button" class="btn btn-secondary remove-item"><i class="fas fa-trash"></i></button>
            </div>
        </div>
    `;
    
    itemsContainer.appendChild(itemDiv);
    
    // Configurar eventos
    itemDiv.querySelector('.remove-item').addEventListener('click', function() {
        this.closest('.sale-item').remove();
        calculateSaleTotal();
        verificarLimiteCliente();
    });
    
    itemDiv.querySelector('.product-select').addEventListener('change', function() {
        calculateSaleTotal();
        verificarLimiteCliente();
    });
    
    itemDiv.querySelector('.quantity').addEventListener('change', function() {
        calculateSaleTotal();
        verificarLimiteCliente();
    });
}

function calculateSaleTotal() {
    const totalElement = document.getElementById('sale-total');
    if (!totalElement) return { total: 0, items: 0 };

    let total = 0;
    let items = 0;

    document.querySelectorAll('.sale-item').forEach(item => {
        const productSelect = item.querySelector('.product-select');
        const quantityInput = item.querySelector('.quantity');

        if (productSelect.value && quantityInput.value) {
            const price = parseFloat(productSelect.selectedOptions[0].getAttribute('data-price'));
            const quantity = parseInt(quantityInput.value);

            if (!isNaN(price) && !isNaN(quantity) && quantity > 0) {
                total += price * quantity;
                items += quantity;
            }
        }
    });

    totalElement.textContent = `R$ ${total.toFixed(2)}`;
    return { total, items };
}

function verificarLimiteCliente() {
    const clienteSelect = document.getElementById('sale-client');
    const limiteInfo = document.getElementById('limite-info');

    if (!clienteSelect || !limiteInfo) return;

    const clienteId = parseInt(clienteSelect.value);
    if (!clienteId || !limiteManager) return;

    const { total } = calculateSaleTotal();

    const resultado = limiteManager.verificarLimite(clienteId, total);

    limiteInfo.style.display = 'block';

    if (resultado.sucesso) {
        if (resultado.sobregiro) {
            limiteInfo.innerHTML = `
                <div style="color: #e74c3c;">
                    <i class="fas fa-exclamation-triangle"></i>
                    <strong>ATENÇÃO:</strong> Compra em sobregiro autorizada!
                    <br>
                    <small>Utilizado: R$ ${resultado.utilizado.toFixed(2)} | Limite: R$ ${resultado.cliente.limite.toFixed(2)} | Utilização: ${resultado.percentual.toFixed(1)}%</small>
                </div>
            `;
            limiteInfo.style.background = '#fff3cd';
            limiteInfo.style.border = '1px solid #ffeaa7';
        } else {
            limiteInfo.innerHTML = `
                <div style="color: #27ae60;">
                    <i class="fas fa-check-circle"></i>
                    <strong>Limite disponível:</strong> R$ ${resultado.disponivel.toFixed(2)}
                    <br>
                    <small>Utilizado: R$ ${resultado.utilizado.toFixed(2)} | Limite: R$ ${resultado.cliente.limite.toFixed(2)} | Utilização: ${resultado.percentual.toFixed(1)}%</small>
                </div>
            `;
            limiteInfo.style.background = '#d4edda';
            limiteInfo.style.border = '1px solid #c3e6cb';
        }
    } else {
        limiteInfo.innerHTML = `
            <div style="color: #e74c3c;">
                <i class="fas fa-times-circle"></i>
                <strong>Limite insuficiente!</strong> ${resultado.mensagem}
                <br>
                <small>Utilizado: R$ ${resultado.utilizado.toFixed(2)} | Limite: R$ ${resultado.cliente.limite.toFixed(2)} | Utilização: ${resultado.percentual.toFixed(1)}%</small>
            </div>
        `;
        limiteInfo.style.background = '#f8d7da';
        limiteInfo.style.border = '1px solid #f5c6cb';
    }
}

// 10. SALVAR FORMULÁRIOS - ATUALIZADO COM LIMITES E DEVOLUÇÕES
function saveForm() {
    const form = document.getElementById('modal-form');
    if (!form) return;

    const type = form.getAttribute('data-type');
    const id = form.getAttribute('data-id');

    if (type === 'client') {
        saveClient(id);
    } else if (type === 'product') {
        saveProduct(id);
    } else if (type === 'sale') {
        saveSale(id);
    } else if (type === 'return') {
        saveReturn(id);
    }
}

function saveClient(id) {
    const name = document.getElementById('client-name').value.trim();
    const email = document.getElementById('client-email').value.trim();
    const phone = document.getElementById('client-phone').value.trim();
    const city = document.getElementById('client-city').value.trim();
    const limite = parseFloat(document.getElementById('client-limite').value) || 0;

    if (!name || !email || !phone || !city) {
        alert('Por favor, preencha todos os campos obrigatórios.');
        return;
    }

    if (id) {
        const index = clients.findIndex(c => c.id === parseInt(id));
        if (index !== -1) {
            const clienteAntigo = clients[index];
            const utilizado = clienteAntigo.limite_utilizado || 0;
            const novoDisponivel = limite - utilizado;

            clients[index] = {
                ...clients[index],
                name,
                email,
                phone,
                city,
                limite: limite,
                limite_utilizado: utilizado,
                limite_disponivel: novoDisponivel >= 0 ? novoDisponivel : 0
            };
        }
    } else {
        const newId = clients.length > 0 ? Math.max(...clients.map(c => c.id)) + 1 : 1;
        clients.push({
            id: newId,
            name,
            email,
            phone,
            city,
            date: new Date().toISOString().split('T')[0],
            limite: limite,
            limite_utilizado: 0,
            limite_disponivel: limite
        });
    }

    localStorage.setItem('clients', JSON.stringify(clients));
    if (window.app?.modules?.database) {
        window.app.modules.database.tables.clients = clients;
        window.app.modules.database.save('clients');
    }

    loadClients();
    updateDashboard();
    document.getElementById('modal').classList.remove('active');
    window.app?.showToast('Cliente salvo com sucesso!', 'success');
}

function saveProduct(id) {
    const name = document.getElementById('product-name').value.trim();
    const code = document.getElementById('product-code').value.trim();
    const category = document.getElementById('product-category').value;
    const price = parseFloat(document.getElementById('product-price').value);
    const stock = parseInt(document.getElementById('product-stock').value);
    const status = document.getElementById('product-status').value;

    if (!name || !code || !category || isNaN(price) || isNaN(stock)) {
        alert('Por favor, preencha todos os campos obrigatórios com valores válidos.');
        return;
    }

    if (id) {
        const index = products.findIndex(p => p.id === parseInt(id));
        if (index !== -1) {
            products[index] = {
                ...products[index],
                name,
                code,
                category,
                price,
                stock,
                status
            };
        }
    } else {
        const newId = products.length > 0 ? Math.max(...products.map(p => p.id)) + 1 : 1;
        products.push({
            id: newId,
            name,
            code,
            category,
            price,
            stock,
            status
        });
    }

    localStorage.setItem('products', JSON.stringify(products));
    if (window.app?.modules?.database) {
        window.app.modules.database.tables.products = products;
        window.app.modules.database.save('products');
    }
    loadProducts();
    updateDashboard();
    document.getElementById('modal').classList.remove('active');
    window.app?.showToast('Produto salvo com sucesso!', 'success');
}

function saveSale(id) {
    const clientId = parseInt(document.getElementById('sale-client').value);
    const date = document.getElementById('sale-date').value;
    const status = document.getElementById('sale-status').value;

    if (!clientId || !date) {
        alert('Por favor, selecione um cliente e informe a data da venda.');
        return;
    }

    const client = clients.find(c => c.id === clientId);
    if (!client) {
        alert('Cliente não encontrado.');
        return;
    }

    const { total: valorCompra, items } = calculateSaleTotal();

    // Verificar limite antes de salvar
    if (limiteManager) {
        const verificação = limiteManager.verificarLimite(clientId, valorCompra);

        if (!verificação.sucesso && !confirm(`ATENÇÃO: ${verificação.mensagem}\n\nDeseja continuar mesmo assim?`)) {
            return;
        }
    }

    if (items === 0) {
        alert('Adicione pelo menos um produto à venda.');
        return;
    }

    // Coletar produtos selecionados com detalhes
    const saleItems = [];
    let vendaAntiga = null;
    let valorAntigo = 0;

    if (id) {
        vendaAntiga = sales.find(s => s.id === parseInt(id));
        valorAntigo = vendaAntiga ? vendaAntiga.total : 0;
    }

    document.querySelectorAll('.sale-item').forEach(item => {
        const productSelect = item.querySelector('.product-select');
        const quantityInput = item.querySelector('.quantity');

        if (productSelect.value && quantityInput.value) {
            const productId = parseInt(productSelect.value);
            const product = products.find(p => p.id === productId);
            const quantity = parseInt(quantityInput.value);

            if (product && quantity > 0) {
                const subtotal = product.price * quantity;

                // Salvar detalhes completos do produto
                saleItems.push({
                    productId: product.id,
                    productName: product.name,
                    productCode: product.code,
                    quantity: quantity,
                    price: product.price,
                    subtotal: subtotal
                });

                // Atualizar estoque do produto
                if (status === 'completed') {
                    const productIndex = products.findIndex(p => p.id === productId);
                    if (productIndex !== -1) {
                        products[productIndex].stock -= quantity;
                        if (products[productIndex].stock < 0) {
                            products[productIndex].stock = 0;
                        }
                    }
                }
            }
        }
    });

    let saleData;

    if (id) {
        const index = sales.findIndex(s => s.id === parseInt(id));
        if (index !== -1) {
            // Reverter limite da venda antiga se estiver concluída
            if (vendaAntiga && vendaAntiga.status === 'completed' && limiteManager) {
                limiteManager.reverterLimite(clientId, valorAntigo);
            }

            sales[index] = {
                ...sales[index],
                clientId,
                clientName: client.name,
                date,
                items,
                total: valorCompra,
                status,
                saleItems: saleItems
            };
            saleData = sales[index];

            // Atualizar limite com novo valor
            if (status === 'completed' && limiteManager) {
                limiteManager.atualizarLimite(clientId, valorCompra);
            }
        }
    } else {
        const newId = sales.length > 0 ? Math.max(...sales.map(s => s.id)) + 1 : 1;
        const saleCode = `VEND${newId.toString().padStart(3, '0')}`;

        saleData = {
            id: newId,
            code: saleCode,
            clientId,
            clientName: client.name,
            date,
            items,
            total: valorCompra,
            status,
            saleItems: saleItems,
            createdAt: new Date().toISOString()
        };

        sales.push(saleData);

        // Atualizar limite se venda for concluída
        if (status === 'completed' && limiteManager) {
            limiteManager.atualizarLimite(clientId, valorCompra);
        }
    }

    // Salvar dados atualizados
    localStorage.setItem('sales', JSON.stringify(sales));
    localStorage.setItem('products', JSON.stringify(products));

    if (window.app?.modules?.database) {
        window.app.modules.database.tables.sales = sales;
        window.app.modules.database.tables.products = products;
        window.app.modules.database.save('sales');
        window.app.modules.database.save('products');
    }

    loadSales();
    loadProducts();
    updateDashboard();
    document.getElementById('modal').classList.remove('active');

    // OFERECER OPÇÃO DE IMPRESSÃO APÓS SALVAR
    setTimeout(() => {
        const imprimir = confirm('Venda salva com sucesso! Deseja imprimir o comprovante?');

        if (imprimir) {
            imprimirComprovante(saleData);
        }

        window.app?.showToast('Venda salva com sucesso!', 'success');

        // Mostrar mensagem se estoque foi atualizado
        if (status === 'completed') {
            window.app?.showToast('Estoque dos produtos atualizado!', 'info');
        }
    }, 300);
}

// 10.1. FUNÇÃO PARA SALVAR DEVOLUÇÃO (NOVO)
function saveReturn(id) {
    const saleId = parseInt(document.getElementById('return-sale').value);
    const date = document.getElementById('return-date').value;
    const status = document.getElementById('return-status').value;
    
    // Obter motivo da devolução
    const reasonSelect = document.getElementById('return-reason');
    const customReason = document.getElementById('custom-reason');
    let reason = reasonSelect.value;
    
    if (reason === 'Outro' && customReason) {
        reason = customReason.value.trim();
    }

    if (!saleId || !date || !reason) {
        alert('Por favor, preencha todos os campos obrigatórios.');
        return;
    }

    const sale = sales.find(s => s.id === saleId);
    if (!sale) {
        alert('Venda não encontrada.');
        return;
    }

    const { total: valorDevolucao, items } = calculateReturnTotal();

    if (items === 0) {
        alert('Adicione pelo menos um produto à devolução.');
        return;
    }

    // Coletar produtos selecionados com detalhes
    const returnItems = [];
    let devolucaoAntiga = null;

    if (id) {
        devolucaoAntiga = returns.find(r => r.id === parseInt(id));
    }

    document.querySelectorAll('.return-item').forEach(item => {
        const productSelect = item.querySelector('.product-select');
        const quantityInput = item.querySelector('.quantity');

        if (productSelect.value && quantityInput.value) {
            const productId = parseInt(productSelect.value);
            const quantity = parseInt(quantityInput.value);

            if (quantity > 0) {
                // Encontrar o produto na venda original
                const saleItem = sale.saleItems.find(i => i.productId === productId);
                if (saleItem) {
                    const subtotal = saleItem.price * quantity;

                    returnItems.push({
                        productId: productId,
                        productName: saleItem.productName,
                        quantity: quantity,
                        price: saleItem.price,
                        subtotal: subtotal
                    });
                }
            }
        }
    });

    let returnData;

    if (id) {
        const index = returns.findIndex(r => r.id === parseInt(id));
        if (index !== -1) {
            // Reverter alterações anteriores se a devolução estava concluída
            if (devolucaoAntiga && devolucaoAntiga.status === 'completed') {
                // Reverter estoque
                if (devolucaoAntiga.returnItems) {
                    devolucaoAntiga.returnItems.forEach(item => {
                        const product = products.find(p => p.id === item.productId);
                        if (product) {
                            product.stock = Math.max(0, product.stock - item.quantity);
                        }
                    });
                }
                
                // Reverter limite (adicionar valor de volta ao limite utilizado)
                if (limiteManager) {
                    limiteManager.atualizarLimite(sale.clientId, devolucaoAntiga.total);
                }
            }

            returns[index] = {
                ...returns[index],
                saleId,
                saleCode: sale.code,
                clientId: sale.clientId,
                clientName: sale.clientName,
                date,
                items,
                total: valorDevolucao,
                status,
                reason: reason,
                returnItems: returnItems
            };
            returnData = returns[index];
        }
    } else {
        const newId = returns.length > 0 ? Math.max(...returns.map(r => r.id)) + 1 : 1;
        const returnCode = `DEV${newId.toString().padStart(3, '0')}`;

        returnData = {
            id: newId,
            code: returnCode,
            saleId,
            saleCode: sale.code,
            clientId: sale.clientId,
            clientName: sale.clientName,
            date,
            items,
            total: valorDevolucao,
            status,
            reason: reason,
            returnItems: returnItems,
            createdAt: new Date().toISOString()
        };

        returns.push(returnData);
    }

    // Processar devolução se estiver concluída
    if (status === 'completed') {
        // Atualizar estoque (adicionar produtos devolvidos ao estoque)
        returnItems.forEach(item => {
            const product = products.find(p => p.id === item.productId);
            if (product) {
                product.stock += item.quantity;
            }
        });

        // Reverter limite do cliente (diminuir o limite utilizado)
        if (limiteManager) {
            limiteManager.reverterLimite(sale.clientId, valorDevolucao);
        }
    }

    // Salvar dados atualizados
    localStorage.setItem('returns', JSON.stringify(returns));
    localStorage.setItem('products', JSON.stringify(products));

    if (window.app?.modules?.database) {
        window.app.modules.database.tables.returns = returns;
        window.app.modules.database.tables.products = products;
        window.app.modules.database.save('returns');
        window.app.modules.database.save('products');
    }

    loadReturns();
    loadProducts();
    updateDashboard();
    document.getElementById('modal').classList.remove('active');

    // OFERECER OPÇÃO DE IMPRESSÃO APÓS SALVAR
    setTimeout(() => {
        const imprimir = confirm('Devolução salva com sucesso! Deseja imprimir o comprovante?');

        if (imprimir) {
            imprimirComprovanteDevolucao(returnData);
        }

        window.app?.showToast('Devolução salva com sucesso!', 'success');

        // Mostrar mensagem se estoque foi atualizado
        if (status === 'completed') {
            window.app?.showToast('Estoque dos produtos atualizado e limite revertido!', 'info');
        }
    }, 300);
}

// 11. GRÁFICOS/RELATÓRIOS
function initCharts() {
    const ctx = document.getElementById('reportChart');
    if (!ctx) return;

    try {
        reportChart = new Chart(ctx.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun'],
                datasets: [{
                    label: 'Vendas (R$)',
                    data: [12000, 19000, 15000, 25000, 22000, 30000],
                    backgroundColor: 'rgba(52, 152, 219, 0.7)',
                    borderColor: 'rgba(52, 152, 219, 1)',
                    borderWidth: 1
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: function (value) {
                                return 'R$ ' + value.toLocaleString('pt-BR');
                            }
                        }
                    }
                }
            }
        });

        updateReportSummary('sales');
    } catch (error) {
        console.error('Erro no gráfico:', error);
    }
}

function generateReport() {
    if (!reportChart) return;

    const reportType = document.getElementById('report-type').value;

    let labels = [];
    let data = [];
    let title = '';

    switch (reportType) {
        case 'sales':
            title = 'Vendas por Período';
            labels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
            data = [12000, 19000, 15000, 25000, 22000, 30000, 28000, 35000, 32000, 40000, 38000, 45000];
            break;

        case 'products':
            title = 'Produtos Mais Vendidos';
            labels = ['Notebook', 'Mouse', 'Teclado', 'Monitor', 'Cadeira', 'Tablet', 'Impressora'];
            data = [150, 320, 180, 90, 45, 120, 75];
            break;

        case 'clients':
            title = 'Clientes Mais Ativos';
            labels = ['João Silva', 'Maria Santos', 'Pedro Costa', 'Ana Oliveira', 'Carlos Souza', 'Fernanda Lima'];
            data = [12, 10, 8, 7, 6, 5];
            break;

        case 'revenue':
            title = 'Receita Mensal';
            labels = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun'];
            data = [12000, 19000, 15000, 25000, 22000, 30000];
            break;
    }

    reportChart.data.labels = labels;
    reportChart.data.datasets[0].data = data;
    reportChart.data.datasets[0].label = title;
    reportChart.update();

    updateReportSummary(reportType);

    window.app?.showToast('Relatório gerado com sucesso!', 'success');
}

function updateReportSummary(reportType) {
    const summaryContent = document.getElementById('report-summary-content');
    if (!summaryContent) return;

    let summaryHTML = '';

    switch (reportType) {
        case 'sales':
            summaryHTML = `
                <div class="summary-item">
                    <h4>Total de Vendas no Período</h4>
                    <p class="summary-value">R$ 284.000,00</p>
                </div>
                <div class="summary-item">
                    <h4>Vendas Média Mensal</h4>
                    <p class="summary-value">R$ 23.666,67</p>
                </div>
                <div class="summary-item">
                    <h4>Mês com Maior Venda</h4>
                    <p class="summary-value">Dezembro - R$ 45.000,00</p>
                </div>
            `;
            break;

        case 'products':
            summaryHTML = `
                <div class="summary-item">
                    <h4>Produto Mais Vendido</h4>
                    <p class="summary-value">Mouse - 320 unidades</p>
                </div>
                <div class="summary-item">
                    <h4>Total de Produtos Vendidos</h4>
                    <p class="summary-value">980 unidades</p>
                </div>
                <div class="summary-item">
                    <h4>Receita com Produtos</h4>
                    <p class="summary-value">R$ 142.350,00</p>
                </div>
            `;
            break;

        case 'clients':
            summaryHTML = `
                <div class="summary-item">
                    <h4>Cliente Mais Ativo</h4>
                    <p class="summary-value">João Silva - 12 compras</p>
                </div>
                <div class="summary-item">
                    <h4>Total de Clientes Ativos</h4>
                    <p class="summary-value">48 clientes</p>
                </div>
                <div class="summary-item">
                    <h4>Ticket Médio por Cliente</h4>
                    <p class="summary-value">R$ 1.850,00</p>
                </div>
            `;
            break;

        case 'revenue':
            summaryHTML = `
                <div class="summary-item">
                    <h4>Receita Total</h4>
                    <p class="summary-value">R$ 123.000,00</p>
                </div>
                <div class="summary-item">
                    <h4>Crescimento em Relação ao Semestre Anterior</h4>
                    <p class="summary-value positive">+18.5%</p>
                </div>
                <div class="summary-item">
                    <h4>Previsão para o Próximo Semestre</h4>
                    <p class="summary-value">R$ 145.000,00</p>
                </div>
            `;
            break;
    }

    summaryContent.innerHTML = summaryHTML;
}

// 12. IMPORTAR/EXPORTAR
function initImportExport() {
    console.log('Inicializando importação/exportação...');

    // Botões de importação
    document.querySelectorAll('.import-btn').forEach(btn => {
        btn.addEventListener('click', function () {
            const dataType = this.getAttribute('data-type');
            openFileDialog(dataType);
        });
    });

    // Botões de exportação
    document.querySelectorAll('.btn-export').forEach(btn => {
        btn.addEventListener('click', function () {
            const format = this.getAttribute('data-format');
            const dataType = this.getAttribute('data-type');
            console.log(`Exportando ${dataType} em formato ${format}`);
            exportData(dataType, format);
        });
    });

    // Botão de backup
    const exportAllBtn = document.getElementById('export-all-btn');
    if (exportAllBtn) {
        exportAllBtn.addEventListener('click', exportBackup);
    }

    // Botão de procurar arquivo
    const browseBtn = document.getElementById('browse-btn');
    if (browseBtn) {
        browseBtn.addEventListener('click', () => {
            document.getElementById('file-input').click();
        });
    }

    // Input de arquivo
    const fileInput = document.getElementById('file-input');
    if (fileInput) {
        fileInput.addEventListener('change', handleFileSelect);
    }

    // Botões da importação
    const cancelImportBtn = document.getElementById('cancel-import');
    if (cancelImportBtn) {
        cancelImportBtn.addEventListener('click', cancelImport);
    }

    const confirmImportBtn = document.getElementById('confirm-import');
    if (confirmImportBtn) {
        confirmImportBtn.addEventListener('click', confirmImport);
    }
}

function openFileDialog(dataType) {
    currentDataType = dataType;
    document.getElementById('file-input').click();
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    const extension = file.name.split('.').pop().toLowerCase();

    reader.onload = function (e) {
        try {
            const content = e.target.result;

            if (extension === 'json') {
                processJSON(content);
            } else if (extension === 'csv') {
                processCSV(content);
            } else {
                alert('Formato não suportado. Use JSON ou CSV.');
            }
        } catch (error) {
            alert('Erro ao processar arquivo: ' + error.message);
        }
    };

    reader.onerror = function () {
        alert('Erro ao ler arquivo.');
    };

    if (extension === 'json' || extension === 'csv') {
        reader.readAsText(file);
    } else {
        alert('Formato não suportado. Use JSON ou CSV.');
    }
}

function processJSON(content) {
    try {
        console.log('=== PROCESSANDO JSON ===');
        const jsonData = JSON.parse(content);

        let rawData = null;

        if (Array.isArray(jsonData)) {
            rawData = jsonData;
        } else if (typeof jsonData === 'object' && jsonData !== null) {
            if (jsonData.data && Array.isArray(jsonData.data)) {
                rawData = jsonData.data;
            } else if (jsonData.produtos && Array.isArray(jsonData.produtos)) {
                rawData = jsonData.produtos;
            } else if (jsonData.products && Array.isArray(jsonData.products)) {
                rawData = jsonData.products;
            } else if (jsonData.items && Array.isArray(jsonData.items)) {
                rawData = jsonData.items;
            } else if (jsonData.dados && Array.isArray(jsonData.dados)) {
                rawData = jsonData.dados;
            } else {
                const keys = Object.keys(jsonData);
                for (const key of keys) {
                    if (Array.isArray(jsonData[key])) {
                        rawData = jsonData[key];
                        break;
                    }
                }
            }
        }

        if (!rawData || !Array.isArray(rawData)) {
            throw new Error('Formato JSON não suportado. O arquivo deve conter um array ou objeto com array.');
        }

        let processedData = [];

        if (currentDataType === 'clients') {
            processedData = rawData.map(item => ({
                name: item.name || item.nome || item.Nome || item.Name || '',
                email: item.email || item.Email || item.emailAddress || '',
                phone: item.phone || item.telefone || item.Telefone || item.Phone || item.celular || '',
                city: item.city || item.cidade || item.Cidade || item.City || item.localidade || '',
                limite: item.limite || item.Limite || item.limite_credito || item.credit_limit || 0,
                date: item.date || item.data || item.Data || new Date().toISOString().split('T')[0]
            })).filter(item => item.name && item.email);

        } else if (currentDataType === 'products') {
            processedData = rawData.map((item, index) => {
                const name = item.name || item.nome || item.Nome || item.Name ||
                    item.productName || item.produto || item.Produto ||
                    item.Column3 || item.descricao || item.Descricao ||
                    item.description || item.Description ||
                    item.title || item.Title || item.titulo ||
                    item.product || item.Product || '';

                const code = item.code || item.codigo || item.Codigo || item.sku ||
                    item.SKU || item.productCode || item.cod ||
                    item.Column2 || item.id || item.Id || item.ID ||
                    item.reference || item.Referencia ||
                    (item.Produtos ? item.Produtos.toString() : '') ||
                    `IMP${Date.now()}_${index}`;

                const category = item.category || item.categoria || item.Categoria ||
                    item.Category || item.tipo || item.Tipo ||
                    item.Column8 || item.marca || item.Marca ||
                    item.brand || item.Brand || 'Outros';

                let price = 0;
                const priceFields = [
                    item.price, item.preco, item.Preco, item.valor,
                    item.Valor, item.priceValue, item.valorVenda,
                    item.Column5, item.Column6, item.valorUnitario,
                    item.value, item.Value, item.custo, item.Custo
                ];

                for (const field of priceFields) {
                    if (field !== undefined && field !== null && field !== '') {
                        const parsed = parseFloat(field);
                        if (!isNaN(parsed) && parsed > 0) {
                            price = parsed;
                            break;
                        }
                    }
                }

                let stock = 0;
                const stockFields = [
                    item.stock, item.estoque, item.Estoque,
                    item.quantidade, item.Quantidade, item.stockQuantity,
                    item.Column7, item.quantity, item.qtd, item.Qtd,
                    item.quant, item.Quant
                ];

                for (const field of stockFields) {
                    if (field !== undefined && field !== null && field !== '') {
                        const parsed = parseInt(field);
                        if (!isNaN(parsed)) {
                            stock = parsed;
                            break;
                        }
                    }
                }

                let status = 'active';
                const statusField = item.status || item.Status || item.ativo ||
                    item.situacao || item.Situacao || item.Column11 ||
                    item.Column12 || item.active || item.available;

                if (statusField !== undefined && statusField !== null) {
                    const statusStr = statusField.toString().toLowerCase();
                    if (statusStr === 'inactive' || statusStr === 'inativo' ||
                        statusStr === 'não' || statusStr === 'no' || statusStr === 'false' ||
                        statusStr === 'desativado' || statusStr === 'cancelado') {
                        status = 'inactive';
                    }
                }

                return {
                    name: name.toString().trim(),
                    code: code.toString().trim(),
                    category: category.toString().trim(),
                    price: isNaN(price) ? 0 : Math.max(0, price),
                    stock: isNaN(stock) ? 0 : Math.max(0, stock),
                    status: status
                };

            }).filter(item => {
                const hasValidName = item.name && item.name.length > 2;
                const hasValidCode = item.code && item.code.length > 0;
                return hasValidName && (hasValidCode || item.price > 0);
            });

        } else if (currentDataType === 'sales') {
            processedData = rawData.map(item => ({
                clientName: item.clientName || item.cliente || item.Cliente ||
                    item.client || item.Client || item.nomeCliente || '',
                date: item.date || item.data || item.Data ||
                    item.dataVenda || new Date().toISOString().split('T')[0],
                items: parseInt(item.items || item.quantidade || item.Quantity ||
                    item.quantidadeItens || 1),
                total: parseFloat(item.total || item.valorTotal || item.Total ||
                    item.totalValue || item.valor || 0),
                status: item.status || item.Status || item.situacao || 'completed'
            })).filter(item => item.clientName && item.total > 0);
        }

        if (processedData.length > 0) {
            currentImportData = processedData;
            showPreview(processedData);
        } else {
            alert('Nenhum dado válido encontrado.');
        }
    } catch (error) {
        alert('Erro ao processar JSON: ' + error.message);
    }
}

function processCSV(content) {
    const lines = content.split('\n').filter(line => line.trim() !== '');
    if (lines.length < 2) {
        throw new Error('CSV deve ter cabeçalho e dados');
    }

    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    let processedData = [];

    for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',');
        if (values.length !== headers.length) continue;

        const item = {};
        headers.forEach((header, index) => {
            item[header] = values[index]?.trim() || '';
        });

        const convertedItem = convertCSVItem(item);
        if (convertedItem) {
            processedData.push(convertedItem);
        }
    }

    if (processedData.length > 0) {
        currentImportData = processedData;
        showPreview(processedData);
    } else {
        alert('Nenhum dado válido encontrado.');
    }
}

function convertCSVItem(item) {
    if (currentDataType === 'clients') {
        const name = item.name || item.nome || '';
        const email = item.email || '';

        if (!name || !email) return null;

        return {
            name: name,
            email: email,
            phone: item.phone || item.telefone || '',
            city: item.city || item.cidade || '',
            limite: parseFloat(item.limite || item.limite_credito || 0),
            date: item.date || new Date().toISOString().split('T')[0]
        };

    } else if (currentDataType === 'products') {
        const name = item.name || item.nome || item.productname || '';
        const code = item.code || item.codigo || item.sku || '';

        if (!name || !code) return null;

        return {
            name: name,
            code: code,
            category: item.category || item.categoria || 'Outros',
            price: parseFloat(item.price || item.preco || 0),
            stock: parseInt(item.stock || item.estoque || 0),
            status: item.status || 'active'
        };

    } else if (currentDataType === 'sales') {
        const clientName = item.clientname || item.cliente || '';
        const total = parseFloat(item.total || 0);

        if (!clientName || total <= 0) return null;

        return {
            clientName: clientName,
            date: item.date || new Date().toISOString().split('T')[0],
            items: parseInt(item.items || 1),
            total: total,
            status: item.status || 'completed'
        };
    }

    return null;
}

function showPreview(data) {
    const previewArea = document.getElementById('import-preview');
    const previewHead = document.getElementById('preview-head');
    const previewBody = document.getElementById('preview-body');

    if (!previewArea || !previewHead || !previewBody) return;

    previewHead.innerHTML = '';
    previewBody.innerHTML = '';

    let headers = [];

    if (currentDataType === 'clients') {
        headers = ['Nome', 'Email', 'Telefone', 'Cidade', 'Limite', 'Data'];
    } else if (currentDataType === 'products') {
        headers = ['Nome', 'Código', 'Categoria', 'Preço', 'Estoque', 'Status'];
    } else if (currentDataType === 'sales') {
        headers = ['Cliente', 'Data', 'Itens', 'Valor Total', 'Status'];
    }

    const headRow = document.createElement('tr');
    headers.forEach(header => {
        const th = document.createElement('th');
        th.textContent = header;
        headRow.appendChild(th);
    });
    previewHead.appendChild(headRow);

    const limit = Math.min(data.length, 10);

    for (let i = 0; i < limit; i++) {
        const item = data[i];
        const row = document.createElement('tr');

        if (currentDataType === 'clients') {
            row.innerHTML = `
                <td>${item.name}</td>
                <td>${item.email}</td>
                <td>${item.phone}</td>
                <td>${item.city}</td>
                <td>R$ ${(item.limite || 0).toFixed(2)}</td>
                <td>${item.date}</td>
            `;
        } else if (currentDataType === 'products') {
            row.innerHTML = `
                <td>${item.name}</td>
                <td>${item.code}</td>
                <td>${item.category}</td>
                <td>R$ ${item.price.toFixed(2)}</td>
                <td>${item.stock}</td>
                <td>${item.status === 'active' ? 'Ativo' : 'Inativo'}</td>
            `;
        } else if (currentDataType === 'sales') {
            row.innerHTML = `
                <td>${item.clientName}</td>
                <td>${item.date}</td>
                <td>${item.items}</td>
                <td>R$ ${item.total.toFixed(2)}</td>
                <td>${item.status === 'completed' ? 'Concluída' : 'Pendente'}</td>
            `;
        }

        previewBody.appendChild(row);
    }

    if (data.length > limit) {
        const infoRow = document.createElement('tr');
        const infoCell = document.createElement('td');
        infoCell.colSpan = headers.length;
        infoCell.textContent = `... e mais ${data.length - limit} registros`;
        infoCell.style.textAlign = 'center';
        infoCell.style.fontStyle = 'italic';
        infoCell.style.color = '#7f8c8d';
        infoRow.appendChild(infoCell);
        previewBody.appendChild(infoRow);
    }

    previewArea.style.display = 'block';
}

function cancelImport() {
    currentImportData = null;
    currentDataType = null;

    document.getElementById('import-preview').style.display = 'none';
    document.getElementById('file-input').value = '';
}

function confirmImport() {
    if (!currentImportData || currentImportData.length === 0) {
        alert('Nenhum dado para importar.');
        return;
    }

    let importedCount = 0;
    let errors = [];

    currentImportData.forEach((item, index) => {
        try {
            if (currentDataType === 'clients') {
                importClient(item);
            } else if (currentDataType === 'products') {
                importProduct(item);
            } else if (currentDataType === 'sales') {
                importSale(item);
            }
            importedCount++;
        } catch (error) {
            errors.push({
                index: index + 1,
                error: error.message
            });
        }
    });

    localStorage.setItem('clients', JSON.stringify(clients));
    localStorage.setItem('products', JSON.stringify(products));
    localStorage.setItem('sales', JSON.stringify(sales));

    if (window.app?.modules?.database) {
        window.app.modules.database.tables.clients = clients;
        window.app.modules.database.tables.products = products;
        window.app.modules.database.tables.sales = sales;
    }

    loadClients();
    loadProducts();
    loadSales();
    updateDashboard();

    showImportResult(importedCount, errors.length, errors);

    cancelImport();
}

function importClient(item) {
    if (!item.name || !item.email) {
        throw new Error('Nome e email são obrigatórios');
    }

    if (clients.some(c => c.email.toLowerCase() === item.email.toLowerCase())) {
        throw new Error(`Email ${item.email} já cadastrado`);
    }

    const newId = clients.length > 0 ? Math.max(...clients.map(c => c.id)) + 1 : 1;

    clients.push({
        id: newId,
        name: item.name,
        email: item.email,
        phone: item.phone || '',
        city: item.city || '',
        limite: item.limite || 0,
        limite_utilizado: 0,
        limite_disponivel: item.limite || 0,
        date: item.date || new Date().toISOString().split('T')[0]
    });
}

function importProduct(item) {
    if (!item.name || !item.code) {
        throw new Error('Nome e código são obrigatórios');
    }

    if (products.some(p => p.code.toLowerCase() === item.code.toLowerCase())) {
        throw new Error(`Código ${item.code} já cadastrado`);
    }

    const newId = products.length > 0 ? Math.max(...products.map(p => p.id)) + 1 : 1;

    products.push({
        id: newId,
        name: item.name,
        code: item.code,
        category: item.category || 'Outros',
        price: item.price || 0,
        stock: item.stock || 0,
        status: item.status || 'active'
    });
}

function importSale(item) {
    if (!item.clientName) {
        throw new Error('Nome do cliente é obrigatório');
    }

    let client = clients.find(c => c.name.toLowerCase() === item.clientName.toLowerCase());
    let clientId;

    if (client) {
        clientId = client.id;
    } else {
        const newClientId = clients.length > 0 ? Math.max(...clients.map(c => c.id)) + 1 : 1;
        clients.push({
            id: newClientId,
            name: item.clientName,
            email: `${item.clientName.toLowerCase().replace(/\s+/g, '.')}@importado.com`,
            phone: '',
            city: '',
            limite: 0,
            limite_utilizado: 0,
            limite_disponivel: 0,
            date: new Date().toISOString().split('T')[0]
        });
        clientId = newClientId;
    }

    const newId = sales.length > 0 ? Math.max(...sales.map(s => s.id)) + 1 : 1;
    const saleCode = `VEND${newId.toString().padStart(3, '0')}`;

    sales.push({
        id: newId,
        code: saleCode,
        clientId: clientId,
        clientName: item.clientName,
        date: item.date || new Date().toISOString().split('T')[0],
        items: item.items || 1,
        total: item.total || 0,
        status: item.status || 'completed'
    });
}

function showImportResult(successCount, errorCount, errors) {
    let message = `Importação concluída!\n\n`;
    message += `Importados com sucesso: ${successCount}\n`;
    message += `Com erro: ${errorCount}\n\n`;

    if (errors.length > 0) {
        message += `Primeiros erros:\n`;
        errors.slice(0, 3).forEach(err => {
            message += `Linha ${err.index}: ${err.error}\n`;
        });

        if (errors.length > 3) {
            message += `... e mais ${errors.length - 3} erros\n`;
        }
    }

    alert(message);
    window.app?.showToast(`Importação concluída: ${successCount} registros importados`, 'success');
}

// 13. FUNÇÕES DE EXPORTAÇÃO
function exportData(dataType, format) {
    console.log(`Exportando ${dataType} em formato ${format}`);

    let data = [];
    let filename = '';

    switch (dataType) {
        case 'clients':
            data = clients;
            filename = 'clientes';
            break;
        case 'products':
            data = products;
            filename = 'produtos';
            break;
        case 'sales':
            data = sales;
            filename = 'vendas';
            break;
        case 'returns':
            data = returns;
            filename = 'devolucoes';
            break;
        default:
            console.error('Tipo de dados inválido:', dataType);
            alert('Tipo de dados inválido.');
            return;
    }

    if (data.length === 0) {
        alert(`Não há dados de ${dataType} para exportar.`);
        return;
    }

    console.log(`Exportando ${data.length} registros de ${dataType}`);

    if (format === 'csv') {
        exportToCSV(data, filename, dataType);
    } else if (format === 'json') {
        exportToJSON(data, filename, dataType);
    } else {
        console.warn('Formato não reconhecido, usando CSV como padrão');
        exportToCSV(data, filename, dataType);
    }
}

function exportToCSV(data, filename, dataType) {
    try {
        if (data.length === 0) {
            alert(`Não há dados de ${dataType} para exportar.`);
            return;
        }

        const headers = Object.keys(data[0]);
        let csvContent = headers.join(',') + '\n';

        data.forEach(item => {
            const row = headers.map(header => {
                const value = item[header];
                if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
                    return `"${value.replace(/"/g, '""')}"`;
                }
                return value;
            }).join(',');
            csvContent += row + '\n';
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();

        console.log('CSV exportado com sucesso');
        window.app?.showToast('Arquivo CSV exportado com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao exportar CSV:', error);
        alert('Erro ao exportar CSV: ' + error.message);
    }
}

function exportToJSON(data, filename, dataType) {
    try {
        if (data.length === 0) {
            alert(`Não há dados de ${dataType} para exportar.`);
            return;
        }

        const exportData = data.map(item => {
            const cleanItem = { ...item };
            delete cleanItem.internalId;
            delete cleanItem._id;
            delete cleanItem.createdAt;
            delete cleanItem.updatedAt;
            return cleanItem;
        });

        const jsonContent = JSON.stringify(exportData, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}_${new Date().toISOString().slice(0, 10)}.json`;
        link.click();

        console.log('JSON exportado com sucesso:', exportData.length, 'registros');
        window.app?.showToast('Arquivo JSON exportado com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao exportar JSON:', error);
        alert('Erro ao exportar JSON: ' + error.message);
    }
}

function exportBackup() {
    try {
        const backupData = {
            exportedAt: new Date().toISOString(),
            system: 'Sistema de Cadastro v2.0',
            version: '2.0',
            clients: clients,
            products: products,
            sales: sales,
            returns: returns // NOVO
        };

        const jsonContent = JSON.stringify(backupData, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `backup_sistema_${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`;
        link.click();

        console.log('Backup exportado com sucesso');
        window.app?.showToast('Backup exportado com sucesso!', 'success');
    } catch (error) {
        console.error('Erro ao exportar backup:', error);
        alert('Erro ao exportar backup: ' + error.message);
    }
}

// 14. RECURSOS AVANÇADOS
function initAdvancedFeatures() {
    // Adicionar botão de backup automático
    addAutoBackupButton();

    // Adicionar estatísticas avançadas
    addAdvancedStats();

    // Inicializar validações avançadas
    initAdvancedValidations();

    // Configurar cache para dados frequentes
    setupDataCache();

    // Adicionar menu de configurações de limite
    addLimiteConfigMenu();
}

function addAutoBackupButton() {
    const backupSection = document.querySelector('.import-export-options');
    if (backupSection) {
        const autoBackupBtn = document.createElement('button');
        autoBackupBtn.className = 'btn btn-secondary';
        autoBackupBtn.innerHTML = '<i class="fas fa-history"></i> Backup Automático';
        autoBackupBtn.addEventListener('click', setupAutoBackup);
        backupSection.appendChild(autoBackupBtn);
    }
}

function setupAutoBackup() {
    const frequency = prompt('Frequência do backup automático (horas):', '24');
    if (frequency && !isNaN(frequency)) {
        localStorage.setItem('autoBackupFrequency', frequency);
        setInterval(performAutoBackup, parseInt(frequency) * 60 * 60 * 1000);
        window.app?.showToast(`Backup automático configurado para cada ${frequency} horas`, 'success');
    }
}

function performAutoBackup() {
    const backupData = {
        timestamp: new Date().toISOString(),
        clients: clients,
        products: products,
        sales: sales,
        returns: returns // NOVO
    };

    const backupHistory = JSON.parse(localStorage.getItem('backupHistory') || '[]');
    backupHistory.push({
        timestamp: new Date().toISOString(),
        size: `${JSON.stringify(backupData).length / 1024} KB`
    });

    localStorage.setItem('backupHistory', JSON.stringify(backupHistory));

    if (backupHistory.length > 10) {
        backupHistory.shift();
        localStorage.setItem('backupHistory', JSON.stringify(backupHistory));
    }
}

function addAdvancedStats() {
    const dashboard = document.getElementById('dashboard');
    if (!dashboard) return;

    const statsSection = document.createElement('div');
    statsSection.className = 'advanced-stats';
    statsSection.innerHTML = `
        <div class="card">
            <div class="card-header">
                <h3>Estatísticas Avançadas</h3>
            </div>
            <div class="card-body">
                <div class="stat-row">
                    <span>Ticket Médio:</span>
                    <span id="avg-ticket">R$ 0,00</span>
                </div>
                <div class="stat-row">
                    <span>Produtos com Estoque Crítico:</span>
                    <span id="critical-stock">0</span>
                </div>
                <div class="stat-row">
                    <span>Clientes Novos (30 dias):</span>
                    <span id="new-clients">0</span>
                </div>
                <div class="stat-row">
                    <span>Taxa de Conversão:</span>
                    <span id="conversion-rate">0%</span>
                </div>
                <div class="stat-row">
                    <span>Devoluções (30 dias):</span>
                    <span id="recent-returns">0</span>
                </div>
            </div>
        </div>
    `;

    dashboard.querySelector('.dashboard-content').appendChild(statsSection);
    updateAdvancedStats();
}

function updateAdvancedStats() {
    const avgTicket = sales.length > 0 ?
        sales.reduce((sum, sale) => sum + sale.total, 0) / sales.length : 0;
    const avgTicketElement = document.getElementById('avg-ticket');
    if (avgTicketElement) {
        avgTicketElement.textContent = `R$ ${avgTicket.toFixed(2)}`;
    }

    const criticalStock = products.filter(p => p.stock < 5 && p.status === 'active').length;
    const criticalStockElement = document.getElementById('critical-stock');
    if (criticalStockElement) {
        criticalStockElement.textContent = criticalStock;
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const newClients = clients.filter(c => new Date(c.date) > thirtyDaysAgo).length;
    const newClientsElement = document.getElementById('new-clients');
    if (newClientsElement) {
        newClientsElement.textContent = newClients;
    }

    const conversionRate = clients.length > 0 ?
        Math.min(100, Math.round((sales.length / clients.length) * 100)) : 0;
    const conversionRateElement = document.getElementById('conversion-rate');
    if (conversionRateElement) {
        conversionRateElement.textContent = `${conversionRate}%`;
    }

    const recentReturns = returns.filter(r => new Date(r.date) > thirtyDaysAgo).length;
    const recentReturnsElement = document.getElementById('recent-returns');
    if (recentReturnsElement) {
        recentReturnsElement.textContent = recentReturns;
    }
}

function initAdvancedValidations() {
    document.addEventListener('input', function (e) {
        if (e.target.type === 'email' || e.target.id.includes('email')) {
            validateEmailField(e.target);
        }

        if (e.target.type === 'tel' || e.target.id.includes('phone')) {
            formatPhoneField(e.target);
        }
    });
}

function validateEmailField(input) {
    const email = input.value;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (email && !emailRegex.test(email)) {
        input.classList.add('invalid');
    } else {
        input.classList.remove('invalid');
    }
}

function formatPhoneField(input) {
    let phone = input.value.replace(/\D/g, '');

    if (phone.length > 10) {
        phone = phone.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
    } else if (phone.length > 6) {
        phone = phone.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3');
    } else if (phone.length > 2) {
        phone = phone.replace(/^(\d{2})(\d{0,5})$/, '($1) $2');
    } else if (phone.length > 0) {
        phone = phone.replace(/^(\d{0,2})$/, '($1');
    }

    input.value = phone;
}

function setupDataCache() {
    if (window.app?.modules?.cache) {
        window.app.modules.cache.set('dashboardData', {
            clientCount: clients.length,
            productCount: products.length,
            saleCount: sales.length,
            returnCount: returns.length,
            revenue: sales.reduce((sum, sale) => sum + sale.total, 0)
        }, 60000);

        window.app.modules.cache.set('reportData', {
            salesByMonth: getSalesByMonth(),
            topProducts: getTopProducts(),
            topClients: getTopClients()
        }, 300000);
    }
}

function getSalesByMonth() {
    const salesByMonth = {};
    sales.forEach(sale => {
        const month = sale.date.substring(0, 7);
        if (!salesByMonth[month]) {
            salesByMonth[month] = 0;
        }
        salesByMonth[month] += sale.total;
    });
    return salesByMonth;
}

function getTopProducts() {
    // Agora podemos calcular produtos reais mais vendidos
    const productSales = {};

    sales.forEach(sale => {
        if (sale.saleItems) {
            sale.saleItems.forEach(item => {
                if (!productSales[item.productId]) {
                    productSales[item.productId] = {
                        name: item.productName,
                        quantity: 0,
                        revenue: 0
                    };
                }
                productSales[item.productId].quantity += item.quantity;
                productSales[item.productId].revenue += item.subtotal;
            });
        }
    });

    // Converter para array e ordenar por quantidade vendida
    return Object.values(productSales)
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);
}

function getTopClients() {
    const clientSales = {};

    sales.forEach(sale => {
        if (!clientSales[sale.clientId]) {
            clientSales[sale.clientId] = {
                name: sale.clientName,
                purchaseCount: 0,
                totalSpent: 0
            };
        }
        clientSales[sale.clientId].purchaseCount += 1;
        clientSales[sale.clientId].totalSpent += sale.total;
    });

    return Object.values(clientSales)
        .sort((a, b) => b.totalSpent - a.totalSpent)
        .slice(0, 5);
}

function addLimiteConfigMenu() {
    const menu = document.querySelector('.menu');
    if (!menu) return;

    const configItem = document.createElement('li');
    configItem.setAttribute('data-tab', 'config');
    configItem.innerHTML = `
        <i class="fas fa-cog"></i>
        <span>Configurações</span>
    `;

    configItem.addEventListener('click', openConfigPanel);
    menu.appendChild(configItem);

    // Adicionar aba de configurações
    const mainContent = document.getElementById('main-content');
    if (mainContent) {
        const configTab = document.createElement('div');
        configTab.id = 'config';
        configTab.className = 'tab-content';
        configTab.innerHTML = `
            <div class="card">
                <div class="card-header">
                    <h2><i class="fas fa-cog"></i> Configurações do Sistema</h2>
                </div>
                <div class="card-body">
                    <div class="config-section">
                        <h3>Configurações de Limite de Crédito</h3>
                        <div class="form-group">
                            <label>
                                <input type="checkbox" id="alerta-80-percent" checked>
                                Alertar quando cliente atingir 80% do limite
                            </label>
                        </div>
                        <div class="form-group">
                            <label>
                                <input type="checkbox" id="alerta-90-percent" checked>
                                Alertar quando cliente atingir 90% do limite
                            </label>
                        </div>
                        <div class="form-group">
                            <label>
                                <input type="checkbox" id="permitir-sobregiro">
                                Permitir sobregiro (compra acima do limite)
                            </label>
                        </div>
                        <div class="form-group">
                            <label for="max-sobregiro">Percentual máximo de sobregiro:</label>
                            <input type="number" id="max-sobregiro" class="form-control" step="0.01" min="0" max="1" value="0.2">
                            <small>Ex: 0.2 = 20% acima do limite</small>
                        </div>
                        <button class="btn btn-primary" id="salvar-config-limite">
                            <i class="fas fa-save"></i> Salvar Configurações
                        </button>
                    </div>
                    
                    <div class="config-section">
                        <h3>Relatório de Limites</h3>
                        <div class="report-card">
                            <div class="report-stats">
                                <div class="stat-item">
                                    <span class="stat-label">Total de Clientes:</span>
                                    <span class="stat-value">${clients.length}</span>
                                </div>
                                <div class="stat-item">
                                    <span class="stat-label">Clientes com Limite:</span>
                                    <span class="stat-value" id="report-clientes-com-limite">0</span>
                                </div>
                                <div class="stat-item">
                                    <span class="stat-label">Limite Total:</span>
                                    <span class="stat-value" id="report-limite-total">R$ 0,00</span>
                                </div>
                                <div class="stat-item">
                                    <span class="stat-label">Limite Utilizado:</span>
                                    <span class="stat-value" id="report-limite-utilizado">R$ 0,00</span>
                                </div>
                            </div>
                            <button class="btn btn-secondary" id="gerar-relatorio-limites">
                                <i class="fas fa-chart-pie"></i> Gerar Relatório Detalhado
                            </button>
                        </div>
                    </div>
                    
                    <div class="config-section">
                        <h3>Manutenção</h3>
                        <div class="maintenance-actions">
                            <button class="btn btn-warning" id="recalcular-limites">
                                <i class="fas fa-calculator"></i> Recalcular Todos os Limites
                            </button>
                            <button class="btn btn-danger" id="limpar-historico-limites">
                                <i class="fas fa-trash"></i> Limpar Histórico de Limites
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        mainContent.appendChild(configTab);

        // Carregar configurações salvas
        if (limiteManager) {
            document.getElementById('alerta-80-percent').checked = limiteManager.config.alerta_80_percent;
            document.getElementById('alerta-90-percent').checked = limiteManager.config.alerta_90_percent;
            document.getElementById('permitir-sobregiro').checked = limiteManager.config.permitir_sobregiro;
            document.getElementById('max-sobregiro').value = limiteManager.config.max_sobregiro;

            // Atualizar relatório
            const relatorio = limiteManager.getRelatorioLimites();
            document.getElementById('report-clientes-com-limite').textContent = relatorio.clientesComLimite;
            document.getElementById('report-limite-total').textContent = `R$ ${relatorio.limiteTotal.toFixed(2)}`;
            document.getElementById('report-limite-utilizado').textContent = `R$ ${relatorio.limiteUtilizado.toFixed(2)}`;
        }

        // Event listeners para configurações
        document.getElementById('salvar-config-limite').addEventListener('click', salvarConfigLimite);
        document.getElementById('gerar-relatorio-limites').addEventListener('click', gerarRelatorioLimites);
        document.getElementById('recalcular-limites').addEventListener('click', recalcularLimites);
        document.getElementById('limpar-historico-limites').addEventListener('click', limparHistoricoLimites);
    }
}

function openConfigPanel() {
    document.querySelectorAll('.menu li').forEach(li => li.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));

    this.classList.add('active');
    document.getElementById('config').classList.add('active');
}

function salvarConfigLimite() {
    if (!limiteManager) return;

    limiteManager.config.alerta_80_percent = document.getElementById('alerta-80-percent').checked;
    limiteManager.config.alerta_90_percent = document.getElementById('alerta-90-percent').checked;
    limiteManager.config.permitir_sobregiro = document.getElementById('permitir-sobregiro').checked;
    limiteManager.config.max_sobregiro = parseFloat(document.getElementById('max-sobregiro').value);

    limiteManager.salvarConfig();
    window.app?.showToast('Configurações de limite salvas com sucesso!', 'success');
}

function gerarRelatorioLimites() {
    if (!limiteManager) return;

    const relatorio = limiteManager.getRelatorioLimites();

    // Criar janela de relatório
    const reportWindow = window.open('', '_blank', 'width=800,height=600');
    reportWindow.document.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Relatório de Limites de Crédito</title>
            <style>
                * { margin: 0; padding: 0; box-sizing: border-box; font-family: Arial, sans-serif; }
                body { padding: 20px; background: #f8f9fa; }
                .report { background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
                .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #3498db; padding-bottom: 20px; }
                .header h1 { color: #2c3e50; margin-bottom: 10px; }
                .header .date { color: #7f8c8d; font-size: 14px; }
                .stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 30px; }
                .stat-card { background: #f8f9fa; padding: 20px; border-radius: 8px; text-align: center; border-left: 4px solid #3498db; }
                .stat-value { font-size: 24px; font-weight: bold; color: #2c3e50; margin: 10px 0; }
                .stat-label { color: #7f8c8d; font-size: 14px; }
                .clients-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                .clients-table th { background: #3498db; color: white; padding: 12px; text-align: left; }
                .clients-table td { padding: 10px; border-bottom: 1px solid #dee2e6; }
                .clients-table tr:hover { background: #f8f9fa; }
                .badge { padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; }
                .badge-normal { background: #d4edda; color: #155724; }
                .badge-alerta { background: #fff3cd; color: #856404; }
                .badge-critico { background: #f8d7da; color: #721c24; }
                .footer { margin-top: 30px; text-align: center; color: #7f8c8d; font-size: 12px; padding-top: 20px; border-top: 1px solid #dee2e6; }
                .print-btn { background: #3498db; color: white; border: none; padding: 10px 20px; border-radius: 4px; cursor: pointer; margin: 20px 0; }
                .print-btn:hover { background: #2980b9; }
            </style>
        </head>
        <body>
            <div class="report">
                <div class="header">
                    <h1>RELATÓRIO DE LIMITES DE CRÉDITO</h1>
                    <div class="date">Gerado em: ${new Date().toLocaleString('pt-BR')}</div>
                </div>
                
                <div class="stats-grid">
                    <div class="stat-card">
                        <div class="stat-label">Total de Clientes</div>
                        <div class="stat-value">${relatorio.totalClientes}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Clientes com Limite</div>
                        <div class="stat-value">${relatorio.clientesComLimite}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Limite Total</div>
                        <div class="stat-value">R$ ${relatorio.limiteTotal.toFixed(2)}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Limite Utilizado</div>
                        <div class="stat-value">R$ ${relatorio.limiteUtilizado.toFixed(2)}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Limite Disponível</div>
                        <div class="stat-value">R$ ${relatorio.limiteDisponivel.toFixed(2)}</div>
                    </div>
                    <div class="stat-card">
                        <div class="stat-label">Clientes em Alerta</div>
                        <div class="stat-value">${relatorio.clientesEmAlerta}</div>
                    </div>
                </div>
                
                <h3>Clientes com Limite Definido</h3>
                <table class="clients-table">
                    <thead>
                        <tr>
                            <th>Cliente</th>
                            <th>Limite</th>
                            <th>Utilizado</th>
                            <th>Disponível</th>
                            <th>Utilização</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${clients.filter(c => c.limite && c.limite > 0).map(cliente => {
        const utilizado = cliente.limite_utilizado || 0;
        const disponivel = cliente.limite_disponivel || (cliente.limite - utilizado);
        const percentual = (utilizado / cliente.limite) * 100;

        let statusClass = 'badge-normal';
        let statusText = 'Normal';

        if (percentual >= 90) {
            statusClass = 'badge-critico';
            statusText = 'Crítico';
        } else if (percentual >= 80) {
            statusClass = 'badge-alerta';
            statusText = 'Alerta';
        }

        return `
                                <tr>
                                    <td>${cliente.name}</td>
                                    <td>R$ ${cliente.limite.toFixed(2)}</td>
                                    <td>R$ ${utilizado.toFixed(2)}</td>
                                    <td>R$ ${disponivel.toFixed(2)}</td>
                                    <td>${percentual.toFixed(1)}%</td>
                                    <td><span class="badge ${statusClass}">${statusText}</span></td>
                                </tr>
                            `;
    }).join('')}
                    </tbody>
                </table>
                
                <div class="footer">
                    <button class="print-btn" onclick="window.print()">Imprimir Relatório</button>
                    <p>Sistema de Cadastro Avançado - Relatório de Limites</p>
                    <p>© ${new Date().getFullYear()} - Todos os direitos reservados</p>
                </div>
            </div>
            
            <script>
                window.onload = function() {
                    // Auto-print se necessário
                    // window.print();
                };
            </script>
        </body>
        </html>
    `);

    reportWindow.document.close();
}

function recalcularLimites() {
    if (!limiteManager) return;

    if (confirm('Deseja recalcular todos os limites com base nas vendas existentes?')) {
        // Zera todos os limites utilizados
        clients.forEach(cliente => {
            if (cliente.limite && cliente.limite > 0) {
                cliente.limite_utilizado = 0;
                cliente.limite_disponivel = cliente.limite;
            }
        });

        // Recalcula com base nas vendas concluídas
        sales.forEach(venda => {
            if (venda.status === 'completed') {
                const cliente = clients.find(c => c.id === venda.clientId);
                if (cliente && cliente.limite && cliente.limite > 0) {
                    cliente.limite_utilizado = (cliente.limite_utilizado || 0) + venda.total;
                    cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;
                }
            }
        });

        // Subtrai devoluções
        returns.forEach(devolucao => {
            if (devolucao.status === 'completed') {
                const cliente = clients.find(c => c.id === devolucao.clientId);
                if (cliente && cliente.limite && cliente.limite > 0) {
                    cliente.limite_utilizado = Math.max(0, cliente.limite_utilizado - devolucao.total);
                    cliente.limite_disponivel = cliente.limite - cliente.limite_utilizado;
                }
            }
        });

        // Salva alterações
        localStorage.setItem('clients', JSON.stringify(clients));
        if (window.app?.modules?.database) {
            window.app.modules.database.tables.clients = clients;
            window.app.modules.database.save('clients');
        }

        loadClients();
        updateDashboard();
        window.app?.showToast('Limites recalculados com sucesso!', 'success');
    }
}

function limparHistoricoLimites() {
    if (confirm('Deseja realmente limpar todo o histórico de alterações de limite?')) {
        localStorage.removeItem('limiteLogs');
        window.app?.showToast('Histórico de limites limpo com sucesso!', 'success');
    }
}

// 15. FUNÇÕES DE DEPURAÇÃO E TESTE
window.debugSystem = function () {
    console.log('=== DEBUG DO SISTEMA ===');
    console.log('Clientes:', clients);
    console.log('Produtos:', products);
    console.log('Vendas:', sales);
    console.log('Devoluções:', returns);

    if (window.app?.modules) {
        console.log('Cache Stats:', window.app.modules.cache?.getStats());
        console.log('Notifications:', window.app.modules.notifications?.notifications.length);
        console.log('Limite Manager:', window.app.modules.limiteManager?.config);
    }

    console.log('LocalStorage Usage:',
        Object.keys(localStorage).reduce((acc, key) => {
            acc[key] = localStorage.getItem(key).length + ' chars';
            return acc;
        }, {})
    );
    console.log('========================');
};

window.reloadData = function () {
    loadClients();
    loadProducts();
    loadSales();
    loadReturns();
    updateDashboard();
    updateAdvancedStats();
    window.app?.showToast('Dados recarregados!', 'success');
};

window.clearCache = function () {
    if (window.app?.modules?.cache) {
        window.app.modules.cache.clear();
        window.app.showToast('Cache limpo!', 'success');
    }
};

// 16. CSS ADICIONAL PARA ELEMENTOS DINÂMICOS
const style = document.createElement('style');
style.textContent = `
    /* Estilos para sistema de limites e devoluções */
    .invalid {
        border-color: #e74c3c !important;
        box-shadow: 0 0 0 3px rgba(231, 76, 60, 0.2) !important;
    }
    
    .w-100 {
        width: 100% !important;
    }
    
    .grid-2-col {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px;
    }
    
    @media (max-width: 768px) {
        .grid-2-col {
            grid-template-columns: 1fr;
        }
    }
    
    .search-box {
        max-width: 300px;
    }
    
    .report-options {
        display: flex;
        gap: 10px;
        align-items: center;
    }
    
    .btn-group {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
    }
    
    .report-options select {
        flex: 1;
        max-width: 300px;
    }
    
    /* Estilos para botões de ação na tabela */
    .table-actions {
        display: flex;
        gap: 8px;
        justify-content: center;
    }
    
    .action-btn {
        width: 32px;
        height: 32px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        transition: all 0.2s;
        color: white;
    }
    
    .action-btn:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 8px rgba(0,0,0,0.1);
    }
    
    .edit-btn {
        background: #3498db;
    }
    
    .edit-btn:hover {
        background: #2980b9;
    }
    
    .delete-btn {
        background: #e74c3c;
    }
    
    .delete-btn:hover {
        background: #c0392b;
    }
    
    .print-btn {
        background: #27ae60;
    }
    
    .print-btn:hover {
        background: #229954;
    }
    
    .limit-btn {
        background: #9b59b6;
    }
    
    .limit-btn:hover {
        background: #8e44ad;
    }
    
    .return-btn {
        background: #f39c12;
    }
    
    .return-btn:hover {
        background: #d68910;
    }
    
    .view-btn {
        background: #3498db;
    }
    
    .view-btn:hover {
        background: #2980b9;
    }
    
    /* Estilos para informações de limite */
    .limite-info-compact {
        font-size: 12px;
        line-height: 1.3;
    }
    
    .limite-info-compact div {
        font-weight: bold;
        color: #2c3e50;
    }
    
    .limite-info-compact small {
        color: #7f8c8d;
        font-size: 10px;
    }
    
    .limite-badge {
        display: inline-block;
        padding: 3px 8px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: bold;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }
    
    .limite-badge.sem-limite {
        background: #ecf0f1;
        color: #7f8c8d;
        border: 1px solid #bdc3c7;
    }
    
    .limite-badge.normal {
        background: #d4edda;
        color: #155724;
        border: 1px solid #c3e6cb;
    }
    
    .limite-badge.alerta {
        background: #fff3cd;
        color: #856404;
        border: 1px solid #ffeaa7;
    }
    
    .limite-badge.critico {
        background: #f8d7da;
        color: #721c24;
        border: 1px solid #f5c6cb;
    }
    
    /* Estilos para modal de gerenciamento de limite */
    .limite-management {
        max-height: 70vh;
        overflow-y: auto;
        padding-right: 10px;
    }
    
    .limite-management::-webkit-scrollbar {
        width: 6px;
    }
    
    .limite-management::-webkit-scrollbar-track {
        background: #f1f1f1;
        border-radius: 3px;
    }
    
    .limite-management::-webkit-scrollbar-thumb {
        background: #bdc3c7;
        border-radius: 3px;
    }
    
    .limite-management::-webkit-scrollbar-thumb:hover {
        background: #95a5a6;
    }
    
    .limite-current {
        background: #f8f9fa;
        padding: 20px;
        border-radius: 8px;
        margin-bottom: 20px;
        border: 1px solid #dee2e6;
    }
    
    .limite-stats {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 15px;
        margin: 20px 0;
    }
    
    @media (min-width: 768px) {
        .limite-stats {
            grid-template-columns: repeat(4, 1fr);
        }
    }
    
    .stat-box {
        background: white;
        padding: 15px;
        border-radius: 6px;
        border: 1px solid #dee2e6;
        text-align: center;
    }
    
    .stat-label {
        display: block;
        font-size: 12px;
        color: #7f8c8d;
        margin-bottom: 5px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
    }
    
    .stat-value {
        display: block;
        font-size: 18px;
        font-weight: bold;
        color: #2c3e50;
    }
    
    .stat-value.text-warning {
        color: #e67e22;
    }
    
    .stat-value.text-danger {
        color: #e74c3c;
    }
    
    .limite-progress-container {
        margin: 25px 0;
    }
    
    .limite-progress-bar {
        height: 20px;
        background: #ecf0f1;
        border-radius: 10px;
        overflow: hidden;
        position: relative;
        border: 1px solid #bdc3c7;
    }
    
    .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #2ecc71, #3498db, #e74c3c);
        transition: width 0.5s ease;
    }
    
    .progress-markers {
        position: relative;
        height: 10px;
        margin-top: 5px;
    }
    
    .marker {
        position: absolute;
        transform: translateX(-50%);
        font-size: 10px;
        color: #7f8c8d;
        top: 0;
    }
    
    .info-box {
        background: #f8f9fa;
        padding: 15px;
        border-radius: 6px;
        border: 1px solid #dee2e6;
        font-size: 14px;
    }
    
    .info-box p {
        margin: 8px 0;
    }
    
    .info-box strong {
        color: #2c3e50;
        min-width: 150px;
        display: inline-block;
    }
    
    .historico-box {
        max-height: 200px;
        overflow-y: auto;
        border: 1px solid #dee2e6;
        border-radius: 6px;
        padding: 10px;
    }
    
    .historico-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px;
        border-bottom: 1px solid #f1f1f1;
        font-size: 12px;
    }
    
    .historico-item:last-child {
        border-bottom: none;
    }
    
    .historico-item span {
        flex: 1;
        text-align: center;
    }
    
    .form-actions {
        display: flex;
        gap: 10px;
        margin-top: 20px;
        padding-top: 20px;
        border-top: 1px solid #dee2e6;
    }
    
    .form-actions button {
        flex: 1;
    }
    
    /* Estilos para barra de progresso no formulário de cliente */
    .limite-info {
        margin: 15px 0;
        padding: 15px;
        background: #f8f9fa;
        border-radius: 6px;
        border: 1px solid #dee2e6;
    }
    
    .limite-bar {
        height: 10px;
        background: #ecf0f1;
        border-radius: 5px;
        overflow: hidden;
        margin: 10px 0;
    }
    
    .limite-progress {
        height: 100%;
        background: linear-gradient(90deg, #2ecc71, #3498db, #e74c3c);
        transition: width 0.3s ease;
    }
    
    .limite-details {
        display: flex;
        flex-wrap: wrap;
        gap: 15px;
        font-size: 12px;
        color: #7f8c8d;
    }
    
    .limite-details span {
        flex: 1;
        min-width: 120px;
    }
    
    /* Estilos para configurações */
    .config-section {
        margin-bottom: 30px;
        padding-bottom: 20px;
        border-bottom: 1px solid #dee2e6;
    }
    
    .config-section:last-child {
        border-bottom: none;
    }
    
    .config-section h3 {
        color: #2c3e50;
        margin-bottom: 15px;
        padding-bottom: 10px;
        border-bottom: 2px solid #3498db;
    }
    
    .report-card {
        background: #f8f9fa;
        padding: 20px;
        border-radius: 8px;
        border: 1px solid #dee2e6;
    }
    
    .report-stats {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 15px;
        margin-bottom: 20px;
    }
    
    .maintenance-actions {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
    }
    
    /* Estilos para devoluções */
    .return-details {
        max-height: 70vh;
        overflow-y: auto;
        padding-right: 10px;
    }
    
    .return-details .info-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 15px;
        margin-bottom: 20px;
    }
    
    .return-details .info-item {
        margin-bottom: 15px;
    }
    
    .return-details .info-item label {
        display: block;
        font-weight: bold;
        color: #7f8c8d;
        margin-bottom: 5px;
        font-size: 13px;
    }
    
    .return-details .info-item p {
        margin: 0;
        font-size: 14px;
        color: #2c3e50;
    }
    
    .reason-box {
        background: #f8f9fa;
        padding: 15px;
        border-radius: 6px;
        border: 1px solid #dee2e6;
        margin: 15px 0;
        font-size: 14px;
        line-height: 1.5;
    }
    
    .return-item-detail {
        background: white;
        padding: 12px;
        border-radius: 6px;
        border: 1px solid #dee2e6;
        margin-bottom: 10px;
    }
    
    .return-item-detail strong {
        color: #2c3e50;
        display: block;
        margin-bottom: 5px;
    }
    
    .return-item-detail small {
        color: #7f8c8d;
        font-size: 12px;
    }
    
    /* Estilos para formulário de devolução */
    .return-items .no-items {
        text-align: center;
        padding: 20px;
        color: #7f8c8d;
        font-style: italic;
        background: #f8f9fa;
        border-radius: 6px;
        border: 1px dashed #dee2e6;
    }
    
    .return-item {
        background: #f8f9fa;
        padding: 10px;
        border-radius: 5px;
        margin-bottom: 10px;
        border: 1px solid #dee2e6;
    }
    
    .return-item .form-row {
        display: flex;
        gap: 10px;
        align-items: center;
    }
    
    .return-item .form-group {
        flex: 1;
        margin-bottom: 0;
    }
    
    .return-item .remove-item {
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    
    /* Alertas */
    .alert {
        padding: 15px;
        border-radius: 6px;
        margin: 15px 0;
        border: 1px solid transparent;
    }
    
    .alert-info {
        background-color: #e8f4fc;
        border-color: #b6e0fe;
        color: #084298;
    }
    
    .alert-info i {
        color: #3498db;
        margin-right: 8px;
    }
    
    /* Estilos para dashboard */
    .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 20px;
        margin: 20px 0;
    }
    
    .stat-item {
        background: white;
        padding: 20px;
        border-radius: 8px;
        border: 1px solid #dee2e6;
        text-align: center;
    }
    
    .stat-label {
        display: block;
        color: #7f8c8d;
        font-size: 14px;
        margin-bottom: 10px;
    }
    
    .stat-value {
        display: block;
        font-size: 24px;
        font-weight: bold;
        color: #2c3e50;
    }
    
    /* Estilos para busca de produtos */
    .search-product-box {
        background: #f8f9fa;
        padding: 15px;
        border-radius: 8px;
        border: 1px solid #dee2e6;
        margin-bottom: 20px;
    }
    
    .search-product-box .input-group {
        margin-bottom: 10px;
    }
    
    #product-search-results {
        border: 1px solid #dee2e6;
        border-radius: 6px;
        background: white;
        max-height: 300px;
        overflow-y: auto;
        margin-top: 10px;
        padding: 10px;
    }
    
    .search-results-list {
        max-height: 250px;
        overflow-y: auto;
    }
    
    .search-result-item {
        padding: 10px;
        border-bottom: 1px solid #f1f1f1;
        cursor: pointer;
        transition: background 0.2s;
    }
    
    .search-result-item:hover {
        background: #f8f9fa;
    }
    
    .search-result-item:last-child {
        border-bottom: none;
    }
    
    .search-result-item small {
        font-size: 12px;
    }
    
    .add-product-btn {
        padding: 4px 8px;
        font-size: 12px;
    }
`;
document.head.appendChild(style);

console.log('Sistema de Cadastro Avançado com Sistema de Limites para Clientes e Devoluções carregado com sucesso!');

