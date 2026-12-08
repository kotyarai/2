import React, { useState, useEffect, useMemo } from "react";
import rawMockData from './data/mockData.json';
import { loadFromStorage, saveToStorage } from './services/storage.js';
import { enrichProduct, getProductPrice } from './utils/catalogLogic.js';

const ACTIVE_VARIANT = 'variantA';
const dataset = rawMockData[ACTIVE_VARIANT];
const STORAGE_KEY = `pr_de_state_${ACTIVE_VARIANT}`;
const PAGE_TITLES = {
  catalog: `${dataset.companyName} — ${dataset.catalogTitle}`,
  login: `${dataset.companyName} — Вход в систему`,
  detail: `${dataset.companyName} — Карточка товара`,
  orders: `${dataset.companyName} — Управление заказами`,
};
const money = (value) => `${Number(value).toLocaleString('ru-RU')} ₽`;

function ProductCard({ product, onSelect }) {
  const [imageSrc, setImageSrc] = useState(product.image || '/picture.png');
  useEffect(() => setImageSrc(product.image || '/picture.png'), [product.image]);
  return (
    <article className={`product-card ${product.isLowStock ? 'low-stock' : ''}`} onClick={() => onSelect(product.id)} tabIndex="0" onKeyDown={(event) => event.key === 'Enter' && onSelect(product.id)}>
      <img className="product-thumb" src={imageSrc} alt={product.name} onError={() => setImageSrc('/picture.png')} />
      <div>
        <h3 className="product-title">{product.manufacturer_name} | {product.name}</h3>
        <div className="product-meta">
          <span>Категория: {product.categoryName}</span>
          <span className={product.isLowStock ? 'stock-alert' : ''}>Количество: {product.stockLabel} (всего {product.totalStock})</span>
          <span>Состав: {product.composition}</span>
        </div>
      </div>
      <div className="product-price-col">
        {product.discountPercent > 0 && <span className="price-old">{money(product.base_price)}</span>}
        <span className="price-current">{money(product.discountedPrice)}</span>
        {product.discountPercent > 0 ? <span className="discount-badge">Скидка −25%</span> : <span className="field-hint">Без скидки</span>}
      </div>
    </article>
  );
}

function App() {
  const [saved] = useState(() => loadFromStorage(STORAGE_KEY, null));
  const [products, setProducts] = useState(saved?.products || dataset.products);
  const [orders, setOrders] = useState(saved?.orders || dataset.orders);
  const [user, setUser] = useState(null);
  const [screen, setScreen] = useState('catalog');
  const [prevScreen, setPrevScreen] = useState('catalog');
  const [selectedProductId, setSelectedProductId] = useState(null);
  const [loginInput, setLoginInput] = useState('');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [sortBy, setSortBy] = useState('');
  const [draftItems, setDraftItems] = useState([]);
  const [targetClient, setTargetClient] = useState(null);
  const [notice, setNotice] = useState(null);
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [fieldError, setFieldError] = useState('');
  const [orderSearch, setOrderSearch] = useState('');

  useEffect(() => { document.title = PAGE_TITLES[screen] || dataset.companyName; }, [screen]);
  useEffect(() => { saveToStorage(STORAGE_KEY, { products, orders }); }, [products, orders]);

  const canManageOrders = user?.role_code === 'manager' || user?.role_code === 'admin';
  const isAdmin = user?.role_code === 'admin';
  const selectedProduct = products.find((item) => item.id === selectedProductId);
  const enrichedProducts = useMemo(() => products.map((item) => enrichProduct(item, dataset.categories, orders)), [products, orders]);
  const visibleProducts = useMemo(() => enrichedProducts
    .filter((item) => categoryId === 'all' || String(item.category_id) === categoryId)
    .filter((item) => `${item.name} ${item.description} ${item.manufacturer_name}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => sortBy === 'price_asc' ? a.discountedPrice - b.discountedPrice : sortBy === 'price_desc' ? b.discountedPrice - a.discountedPrice : 0), [enrichedProducts, categoryId, search, sortBy]);

  const navigateTo = (nextScreen) => { setPrevScreen(screen); setScreen(nextScreen); setNotice(null); };
  const handleBack = () => { setScreen(prevScreen || 'catalog'); setNotice(null); };
  const notify = (type, title, message) => setNotice({ type, title, message });

  const handleLogin = (event) => {
    event.preventDefault();
    const found = dataset.users.find((item) => item.login === loginInput.trim());
    if (!loginInput.trim() || !found) {
      notify('error', 'Ошибка авторизации', 'Введите существующий логин из стартовых данных.');
      return;
    }
    setUser(found);
    setTargetClient(found.role_code === 'client' ? found : null);
    setLoginInput('');
    setScreen('catalog');
    notify('info', 'Вход выполнен', `Добро пожаловать, ${found.full_name}.`);
  };
  const handleLogout = () => {
    setUser(null); setTargetClient(null); setDraftItems([]); setSearch(''); setCategoryId('all'); setSortBy(''); setScreen('catalog');
  };
  const openProduct = (id, from = screen) => {
    setSelectedProductId(id); setVariantId(''); setQuantity('1'); setFieldError(''); setDraftItems([]); setPrevScreen(from); setScreen('detail');
  };
  const selectedVariant = selectedProduct?.variants.find((item) => String(item.id) === String(variantId));
  const draftQuantityForVariant = (id) => draftItems.filter((item) => item.variant_id === id).reduce((sum, item) => sum + item.quantity, 0);

  const addToDraft = () => {
    if (!selectedProduct || !selectedVariant) { setFieldError('Выберите доступный размер обуви.'); return; }
    if (!/^\d+$/.test(quantity) || Number(quantity) < 1) { setFieldError('Введите целое положительное количество.'); return; }
    const qty = Number(quantity);
    const alreadyDrafted = draftQuantityForVariant(selectedVariant.id);
    if (qty + alreadyDrafted > selectedVariant.quantity) { setFieldError(`Доступно не более ${selectedVariant.quantity - alreadyDrafted} шт. с учётом черновика.`); return; }
    const price = getProductPrice(selectedProduct, orders);
    setDraftItems((prev) => [...prev, {
      id: `${selectedVariant.id}-${Date.now()}`, variant_id: selectedVariant.id, product_id: selectedProduct.id,
      product_name: selectedProduct.name, manufacturer_name: selectedProduct.manufacturer_name,
      size: selectedVariant.size, quantity: qty, unit_price: price,
    }]);
    setQuantity('1'); setFieldError('');
    notify('info', 'Добавлено в заказ', `${selectedProduct.name}, размер ${selectedVariant.size}.`);
  };

  const confirmOrder = () => {
    const owner = targetClient || user;
    if (!owner || draftItems.length === 0) { notify('warning', 'Пустой заказ', 'Добавьте хотя бы одну позицию.'); return; }
    const stockMap = new Map();
    draftItems.forEach((item) => stockMap.set(item.variant_id, (stockMap.get(item.variant_id) || 0) + item.quantity));
    const insufficient = products.some((product) => product.variants.some((variant) => stockMap.has(variant.id) && variant.quantity < stockMap.get(variant.id)));
    if (insufficient) { notify('error', 'Недостаточно товара', 'Остатки изменились. Проверьте состав заказа.'); return; }
    const nextId = orders.length ? Math.max(...orders.map((order) => order.id)) + 1 : 1;
    const newOrder = {
      id: nextId, user_id: owner.id, client_full_name: owner.full_name,
      order_date: new Date().toISOString().slice(0, 10),
      items: draftItems.map((item, index) => ({ ...item, id: Date.now() + index })),
    };
    setProducts((prev) => prev.map((product) => ({ ...product, variants: product.variants.map((variant) => ({ ...variant, quantity: variant.quantity - (stockMap.get(variant.id) || 0) })) })));
    setOrders((prev) => [newOrder, ...prev]); setDraftItems([]); setScreen(prevScreen === 'orders' ? 'orders' : 'catalog');
    notify('info', 'Заказ оформлен', `Заказ №${newOrder.id} сохранён. Остатки обновлены.`);
  };
  const cancelDraft = () => { setDraftItems([]); setQuantity('1'); setScreen(prevScreen === 'orders' ? 'orders' : 'catalog'); setNotice(null); };

  const restoreOrderStock = (order) => {
    const totals = new Map();
    order.items.forEach((item) => totals.set(item.variant_id, (totals.get(item.variant_id) || 0) + item.quantity));
    setProducts((prev) => prev.map((product) => ({ ...product, variants: product.variants.map((variant) => ({ ...variant, quantity: variant.quantity + (totals.get(variant.id) || 0) })) })));
  };
  const deleteOrder = (orderId) => {
    const order = orders.find((item) => item.id === orderId);
    if (!order) return;
    restoreOrderStock(order);
    setOrders((prev) => prev.filter((item) => item.id !== orderId));
    notify('info', 'Заказ удалён', `Заказ №${orderId} удалён, товары возвращены на склад.`);
  };
  const updateOrderDate = (orderId, date) => {
    if (!date) return;
    setOrders((prev) => prev.map((order) => order.id === orderId ? { ...order, order_date: date } : order));
  };
  const deleteOrderItem = (orderId, itemId) => {
    const order = orders.find((item) => item.id === orderId);
    const item = order?.items.find((entry) => entry.id === itemId);
    if (!item || !window.confirm('Удалить позицию из заказа? Количество будет возвращено на склад.')) return;
    setProducts((prev) => prev.map((product) => ({ ...product, variants: product.variants.map((variant) => variant.id === item.variant_id ? { ...variant, quantity: variant.quantity + item.quantity } : variant) })));
    setOrders((prev) => prev.map((entry) => entry.id === orderId ? { ...entry, items: entry.items.filter((line) => line.id !== itemId) } : entry));
    notify('info', 'Позиция удалена', 'Количество возвращено на склад.');
  };

  const openManagerOrder = (productId) => {
    if (!targetClient) { notify('warning', 'Выберите клиента', 'Укажите клиента, на которого оформляется заказ.'); return; }
    openProduct(productId, 'orders');
  };

  return <div>
    <header className="app-header">
      <div className="brand" onClick={() => { setScreen('catalog'); setNotice(null); }} role="button" tabIndex="0">
        <img src="/logo.png" alt="Логотип" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} />
        <div><div className="brand-title">{dataset.companyName}</div><div className="brand-subtitle">Система оформления заказов</div></div>
      </div>
      <div className="header-actions">
        {canManageOrders && <button className="btn" onClick={() => navigateTo('orders')}>Заказы</button>}
        {user ? <><div className="user-badge"><div className="user-fio">{user.full_name}</div><div className="user-role">{user.role_name}</div></div><button className="btn" onClick={handleLogout}>Выйти</button></>
          : <button className="btn btn-primary" onClick={() => navigateTo('login')}>Войти</button>}
      </div>
    </header>
    <main className="container">
      {notice && <div className={`notice notice-${notice.type}`}><div className="notice-body"><span className="notice-icon">{notice.type === 'error' ? '⚠' : notice.type === 'warning' ? '!' : 'ℹ'}</span><div><strong>{notice.title}: </strong>{notice.message}</div></div><button className="btn" onClick={() => setNotice(null)}>Закрыть</button></div>}

      {screen === 'login' && <section className="panel login-box"><div className="page-bar"><h1>Вход в систему</h1><button className="btn" onClick={handleBack}>← Назад</button></div>
        <form onSubmit={handleLogin}><label htmlFor="login-input"><strong>Логин пользователя</strong></label><input id="login-input" className="input" value={loginInput} onChange={(event) => setLoginInput(event.target.value)} placeholder="Например: client1" autoComplete="username" /><button className="btn btn-primary full-width" type="submit">Войти</button></form>
        <p className="field-hint">Тестовые учётные записи: client1, client2, manager1, admin1. Пароль не требуется.</p>
      </section>}

      {screen === 'catalog' && <section><div className="page-bar"><h1>{dataset.catalogTitle}</h1><span className="field-hint">{user ? `Вы вошли как ${user.role_name}` : 'Гостевой просмотр'}</span></div>
        {user && <div className="filters-bar"><input className="input" placeholder="Поиск по названию и описанию..." value={search} onChange={(event) => setSearch(event.target.value)} /><select className="select" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="all">Все категории</option>{dataset.categories.map((category) => <option key={category.id} value={String(category.id)}>{category.name}</option>)}</select><select className="select" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="">Цена: без сортировки</option><option value="price_asc">Цена: по возрастанию</option><option value="price_desc">Цена: по убыванию</option></select></div>}
        <div className="catalog-list">{visibleProducts.map((product) => <ProductCard key={product.id} product={product} onSelect={(id) => openProduct(id, 'catalog')} />)}{visibleProducts.length === 0 && <div className="panel empty-state">По вашему запросу товары не найдены.</div>}</div>
      </section>}

      {screen === 'detail' && selectedProduct && <section className="panel"><div className="page-bar"><h1>Карточка товара</h1><button className="btn" onClick={handleBack}>← Назад</button></div>
        <div className="detail-grid"><img className="detail-image" src={selectedProduct.image || '/picture.png'} alt={selectedProduct.name} onError={(event) => { event.currentTarget.onerror = null; event.currentTarget.src = '/picture.png'; }} />
          <div><h2>{selectedProduct.manufacturer_name} | {selectedProduct.name}</h2><p>{selectedProduct.description}</p><p><strong>Категория:</strong> {selectedProduct.category_name}</p><p><strong>Состав:</strong> {selectedProduct.composition}</p><p><strong>Цена:</strong> {money(getProductPrice(selectedProduct, orders))} {getProductPrice(selectedProduct, orders) < selectedProduct.base_price && <span className="price-old">{money(selectedProduct.base_price)}</span>}</p>
            <h3>Выберите размер</h3><div className="size-buttons">{selectedProduct.variants.map((variant) => <button key={variant.id} className={`size-btn ${String(variantId) === String(variant.id) ? 'active' : ''}`} disabled={variant.quantity <= 0} onClick={() => { setVariantId(String(variant.id)); setFieldError(''); setQuantity('1'); }}>{variant.size} · {variant.quantity} шт.</button>)}</div>
            {user ? <><label htmlFor="quantity"><strong>Количество пар</strong></label><input id="quantity" className="input quantity-input" inputMode="numeric" value={quantity} onChange={(event) => { const raw = event.target.value; if (!/^\d*$/.test(raw)) { setFieldError('Введите целое положительное число.'); return; } setQuantity(raw); if (selectedVariant && Number(raw) + draftQuantityForVariant(selectedVariant.id) > selectedVariant.quantity) setFieldError(`Доступно не более ${selectedVariant.quantity - draftQuantityForVariant(selectedVariant.id)} шт.`); else setFieldError(''); }} />{fieldError && <div className="field-error">{fieldError}</div>}<div className="button-row"><button className="btn btn-primary" onClick={addToDraft}>Добавить в заказ</button><button className="btn" onClick={confirmOrder} disabled={draftItems.length === 0}>Оформить заказ</button><button className="btn btn-danger" onClick={cancelDraft}>Отказаться</button></div></> : <div className="notice notice-info">Для оформления заказа войдите в систему.</div>}
          </div>
        </div>
        {user && draftItems.length > 0 && <div className="draft-panel"><h3>Черновик заказа</h3>{draftItems.map((item) => <div className="draft-line" key={item.id}><span>{item.manufacturer_name} | {item.product_name}, размер {item.size} × {item.quantity}</span><strong>{money(item.unit_price * item.quantity)}</strong><button className="btn btn-danger btn-small" onClick={() => setDraftItems((prev) => prev.filter((line) => line.id !== item.id))}>Убрать</button></div>)}<p><strong>Итого: {money(draftItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0))}</strong></p><button className="btn btn-primary" onClick={confirmOrder}>Подтвердить заказ</button></div>}
      </section>}

      {screen === 'orders' && canManageOrders && <section className="panel"><div className="page-bar"><h1>Управление заказами — {user.role_name}</h1><button className="btn" onClick={handleBack}>← Назад</button></div>
        <div className="manager-tools"><div><label htmlFor="target-client"><strong>Клиент для нового заказа</strong></label><select id="target-client" className="select" value={targetClient?.id || ''} onChange={(event) => setTargetClient(dataset.users.find((item) => item.id === Number(event.target.value)) || null)}><option value="">Выберите клиента</option>{dataset.users.filter((item) => item.role_code === 'client').map((client) => <option key={client.id} value={client.id}>{client.full_name}</option>)}</select></div><div><label htmlFor="order-product-search"><strong>Поиск товара для добавления</strong></label><input id="order-product-search" className="input" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Название товара..." /></div></div>
        <div className="quick-products">{products.filter((item) => item.name.toLowerCase().includes(orderSearch.toLowerCase())).map((item) => <button className="btn" key={item.id} onClick={() => openManagerOrder(item.id)}>{item.name} →</button>)}</div>
        <h2>Список заказов ({orders.length})</h2>
        {orders.length === 0 && <p>Заказов пока нет.</p>}
        {orders.map((order) => <article className="order-card" key={order.id}><div className="order-heading"><div><strong>Заказ №{order.id}</strong><span>{order.client_full_name}</span></div><div className="order-total"><strong>{money(order.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0))}</strong><span>{order.order_date}</span></div></div>
          {isAdmin && <label className="date-edit">Дата заказа: <input className="input date-input" type="date" value={order.order_date} onChange={(event) => updateOrderDate(order.id, event.target.value)} /></label>}
          <div className="table-wrap"><table className="table"><thead><tr><th>Товар</th><th>Размер</th><th>Кол-во</th><th>Цена за пару</th>{isAdmin && <th>Действие</th>}</tr></thead><tbody>{order.items.map((item) => <tr key={item.id}><td>{item.manufacturer_name} | {item.product_name}</td><td>{item.size}</td><td>{item.quantity}</td><td>{money(item.unit_price)}</td>{isAdmin && <td><button className="btn btn-danger btn-small" onClick={() => deleteOrderItem(order.id, item.id)}>Удалить позицию</button></td>}</tr>)}</tbody></table></div>
          <div className="order-actions"><button className="btn btn-danger" onClick={() => deleteOrder(order.id)}>Удалить заказ целиком</button></div>
        </article>)}
      </section>}
      {screen === 'orders' && !canManageOrders && <section className="panel"><h1>Доступ запрещён</h1><button className="btn" onClick={() => setScreen('catalog')}>← В каталог</button></section>}
    </main>
  </div>;
}

export default App;
