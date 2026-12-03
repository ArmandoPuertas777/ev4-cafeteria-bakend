import { useEffect, useMemo, useState } from 'react'
import api from '../api/client.js'
import { describeApiError, fetchAllPages } from '../api/resources.js'
import { formatPrice, formatUtcDateTime, getNextPickupUtcValue, validatePickupUtcValue } from '../utils/format.js'

const orderStatusLabels = {
  pendiente: 'Pendiente',
  en_preparacion: 'En preparación',
  listo: 'Listo para retirar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
}

function isOrderable(product) {
  return product.is_available && product.stock > 0
}

function getAddButtonLabel(product, cartQuantity) {
  if (!product.is_available) {
    return 'No disponible'
  }
  if (product.stock <= 0) {
    return 'Sin stock'
  }
  return cartQuantity >= 10 ? 'Máximo alcanzado' : 'Agregar'
}

function ClientWorkspace() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [orders, setOrders] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [ordersError, setOrdersError] = useState('')
  const [activeTab, setActiveTab] = useState('catalog')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const [cart, setCart] = useState({})
  const [pickupTime, setPickupTime] = useState(getNextPickupUtcValue)
  const [orderError, setOrderError] = useState('')
  const [orderMessage, setOrderMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [busyOrderId, setBusyOrderId] = useState(null)

  useEffect(() => {
    let active = true

    async function loadWorkspace() {
      const [catalogResult, ordersResult] = await Promise.allSettled([
        Promise.all([
          fetchAllPages('/products/'),
          fetchAllPages('/categories/'),
        ]),
        fetchAllPages('/pedidos/'),
      ])

      if (!active) {
        return
      }

      if (catalogResult.status === 'fulfilled') {
        setProducts(catalogResult.value[0])
        setCategories(catalogResult.value[1])
      } else {
        setCatalogError(describeApiError(catalogResult.reason))
      }

      if (ordersResult.status === 'fulfilled') {
        setOrders(ordersResult.value)
      } else {
        setOrdersError(describeApiError(ordersResult.reason))
      }

      setIsLoading(false)
    }

    loadWorkspace()
    return () => {
      active = false
    }
  }, [])

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es')

    return products.filter((product) => {
      const matchesSearch = !normalizedSearch || [
        product.name,
        product.code,
        product.description,
      ].some((value) => value?.toLocaleLowerCase('es').includes(normalizedSearch))
      const matchesCategory = (
        categoryFilter === 'all'
        || String(product.category) === categoryFilter
      )
      const matchesAvailability = (
        availabilityFilter === 'all'
        || (
          availabilityFilter === 'available'
          && isOrderable(product)
        )
        || (
          availabilityFilter === 'out-of-stock'
          && product.stock <= 0
        )
        || (
          availabilityFilter === 'unavailable'
          && !product.is_available
        )
      )

      return matchesSearch && matchesCategory && matchesAvailability
    })
  }, [availabilityFilter, categoryFilter, products, search])

  const cartItems = useMemo(
    () => products
      .filter((product) => Number(cart[product.id]) > 0)
      .map((product) => ({ ...product, quantity: Number(cart[product.id]) })),
    [cart, products],
  )
  const cartQuantity = cartItems.reduce((total, item) => total + item.quantity, 0)
  const cartTotal = cartItems.reduce(
    (total, item) => total + Number(item.price) * item.quantity,
    0,
  )

  function addToCart(product) {
    setCart((currentCart) => {
      const currentQuantity = Number(currentCart[product.id] || 0)
      const totalQuantity = Object.values(currentCart)
        .reduce((total, quantity) => total + Number(quantity), 0)
      if (
        !isOrderable(product)
        || currentQuantity >= product.stock
        || totalQuantity >= 10
      ) {
        return currentCart
      }

      return { ...currentCart, [product.id]: currentQuantity + 1 }
    })
    setOrderError('')
    setOrderMessage('')
  }

  function updateCartQuantity(product, requestedQuantity) {
    setCart((currentCart) => {
      const quantity = Math.floor(Number(requestedQuantity))
      const currentQuantity = Number(currentCart[product.id] || 0)
      const otherQuantity = Object.values(currentCart)
        .reduce((total, itemQuantity) => total + Number(itemQuantity), 0)
        - currentQuantity

      if (!Number.isFinite(quantity) || quantity <= 0) {
        const nextCart = { ...currentCart }
        delete nextCart[product.id]
        return nextCart
      }

      const limit = Math.min(product.stock, 10 - otherQuantity)
      return {
        ...currentCart,
        [product.id]: Math.max(1, Math.min(quantity, limit)),
      }
    })
  }

  function removeFromCart(productId) {
    setCart((currentCart) => {
      const nextCart = { ...currentCart }
      delete nextCart[productId]
      return nextCart
    })
  }

  function adjustStockFromOrder(order, direction) {
    const quantities = new Map(
      order.detalles.map((detail) => [detail.producto, detail.cantidad]),
    )
    setProducts((currentProducts) => currentProducts.map((product) => {
      const quantity = quantities.get(product.id)
      return quantity
        ? { ...product, stock: Math.max(0, product.stock + direction * quantity) }
        : product
    }))
  }

  async function submitOrder(event) {
    event.preventDefault()
    setOrderError('')
    setOrderMessage('')

    if (cartItems.length === 0) {
      setOrderError('Agrega al menos un producto antes de confirmar el pedido.')
      return
    }

    const pickupError = validatePickupUtcValue(pickupTime)
    if (pickupError) {
      setOrderError(pickupError)
      return
    }

    setIsSubmitting(true)
    try {
      const { data } = await api.post('/pedidos/', {
        fecha_retiro: `${pickupTime}:00Z`,
        detalles: cartItems.map((item) => ({
          producto: item.id,
          cantidad: item.quantity,
        })),
      })
      adjustStockFromOrder(data, -1)
      setCart({})
      setPickupTime(getNextPickupUtcValue())
      setOrders((currentOrders) => [data, ...currentOrders])
      setOrderMessage(`Pedido #${data.id} creado correctamente.`)
      setActiveTab('orders')
    } catch (error) {
      setOrderError(describeApiError(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function cancelOrder(order) {
    if (!window.confirm(`¿Cancelar el pedido #${order.id}?`)) {
      return
    }

    setBusyOrderId(order.id)
    setOrdersError('')
    try {
      const { data } = await api.post(`/pedidos/${order.id}/cancelar/`)
      adjustStockFromOrder(data, 1)
      setOrders((currentOrders) => currentOrders.map((currentOrder) => (
        currentOrder.id === order.id ? data : currentOrder
      )))
    } catch (error) {
      setOrdersError(describeApiError(error))
    } finally {
      setBusyOrderId(null)
    }
  }

  function productName(productId) {
    return products.find((product) => product.id === productId)?.name
      || `Producto #${productId}`
  }

  if (isLoading) {
    return <p className="workspace-loading" role="status">Cargando catálogo y pedidos…</p>
  }

  return (
    <section className="workspace">
      <nav className="workspace-tabs" aria-label="Secciones de cliente">
        <button
          aria-pressed={activeTab === 'catalog'}
          className="workspace-tab"
          onClick={() => setActiveTab('catalog')}
          type="button"
        >
          Catálogo
        </button>
        <button
          aria-pressed={activeTab === 'cart'}
          className="workspace-tab"
          onClick={() => setActiveTab('cart')}
          type="button"
        >
          Carrito <span className="tab-count">{cartQuantity}</span>
        </button>
        <button
          aria-pressed={activeTab === 'orders'}
          className="workspace-tab"
          onClick={() => setActiveTab('orders')}
          type="button"
        >
          Mis pedidos
        </button>
      </nav>

      {orderMessage && (
        <div className="workspace-notice workspace-notice-success" role="status">
          {orderMessage}
        </div>
      )}
      {orderError && (
        <div className="workspace-notice workspace-notice-error" role="alert">
          {orderError}
        </div>
      )}

      {activeTab === 'catalog' && (
        <section className="workspace-section" aria-labelledby="catalog-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Hecho para disfrutar</p>
              <h2 id="catalog-title">Nuestro catálogo</h2>
            </div>
            <span className="muted-copy">{filteredProducts.length} productos</span>
          </div>

          <div className="filter-toolbar">
            <label className="filter-search">
              <span>Buscar</span>
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Nombre, código o descripción"
                type="search"
                value={search}
              />
            </label>
            <label>
              <span>Categoría</span>
              <select
                onChange={(event) => setCategoryFilter(event.target.value)}
                value={categoryFilter}
              >
                <option value="all">Todas las categorías</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Disponibilidad</span>
              <select
                onChange={(event) => setAvailabilityFilter(event.target.value)}
                value={availabilityFilter}
              >
                <option value="all">Todos</option>
                <option value="available">Disponibles para pedir</option>
                <option value="out-of-stock">Sin stock</option>
                <option value="unavailable">No disponibles</option>
              </select>
            </label>
          </div>

          {catalogError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              {catalogError}
            </div>
          )}

          {filteredProducts.length > 0 ? (
            <div className="product-grid">
              {filteredProducts.map((product) => {
                const canOrder = isOrderable(product)
                return (
                  <article className="product-card" key={product.id}>
                    <div className="product-card-top">
                      <span className="product-code">{product.code}</span>
                      <span className={`availability-pill ${canOrder ? 'is-available' : 'is-unavailable'}`}>
                        {canOrder ? `${product.stock} disponibles` : (
                          product.is_available ? 'Sin stock' : 'No disponible'
                        )}
                      </span>
                    </div>
                    <h3>{product.name}</h3>
                    <p className="product-description">
                      {product.description || 'Una opción preparada con dedicación.'}
                    </p>
                    <p className="product-category">
                      {categories.find((category) => category.id === product.category)?.name
                        || 'Cafetería Fiores'}
                    </p>
                    <div className="product-card-bottom">
                      <strong>{formatPrice(product.price)}</strong>
                      <button
                        className="button button-primary"
                        disabled={!canOrder || cartQuantity >= 10}
                        onClick={() => addToCart(product)}
                        type="button"
                      >
                        {getAddButtonLabel(product, cartQuantity)}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <p className="empty-state">No encontramos productos con esos filtros.</p>
          )}
        </section>
      )}

      {activeTab === 'cart' && (
        <section className="workspace-section" aria-labelledby="cart-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Tu selección</p>
              <h2 id="cart-title">Carrito de compras</h2>
            </div>
            <span className="muted-copy">{cartQuantity} de 10 unidades</span>
          </div>

          {cartItems.length === 0 ? (
            <div className="empty-state">
              <p>Tu carrito está vacío.</p>
              <button
                className="button button-secondary"
                onClick={() => setActiveTab('catalog')}
                type="button"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            <div className="cart-layout">
              <div className="cart-lines">
                {cartItems.map((item) => (
                  <article className="cart-line" key={item.id}>
                    <div className="cart-line-info">
                      <strong>{item.name}</strong>
                      <span>{formatPrice(item.price)} c/u · {item.stock} en stock</span>
                    </div>
                    <label className="quantity-control">
                      <span>Cantidad</span>
                      <input
                        aria-label={`Cantidad de ${item.name}`}
                        max={Math.min(item.stock, 10)}
                        min="1"
                        onChange={(event) => updateCartQuantity(item, event.target.value)}
                        type="number"
                        value={item.quantity}
                      />
                    </label>
                    <strong className="cart-line-total">
                      {formatPrice(Number(item.price) * item.quantity)}
                    </strong>
                    <button
                      aria-label={`Quitar ${item.name} del carrito`}
                      className="text-button"
                      onClick={() => removeFromCart(item.id)}
                      type="button"
                    >
                      Quitar
                    </button>
                  </article>
                ))}
              </div>

              <form className="checkout-card" onSubmit={submitOrder}>
                <p className="eyebrow">Retiro programado</p>
                <label htmlFor="pickup-time">Fecha y hora (UTC)</label>
                <input
                  id="pickup-time"
                  min={getNextPickupUtcValue()}
                  onChange={(event) => setPickupTime(event.target.value)}
                  required
                  type="datetime-local"
                  value={pickupTime}
                />
                <p className="form-hint">
                  Elige entre 08:00 y 18:00 UTC, con al menos 20 minutos de anticipación.
                </p>
                <div className="checkout-total">
                  <span>Total</span>
                  <strong>{formatPrice(cartTotal)}</strong>
                </div>
                <button
                  className="button button-primary checkout-button"
                  disabled={isSubmitting || cartQuantity > 10}
                  type="submit"
                >
                  {isSubmitting ? 'Creando pedido…' : 'Confirmar pedido'}
                </button>
              </form>
            </div>
          )}
        </section>
      )}

      {activeTab === 'orders' && (
        <section className="workspace-section" aria-labelledby="orders-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Seguimiento</p>
              <h2 id="orders-title">Historial de pedidos</h2>
            </div>
            <span className="muted-copy">{orders.length} pedidos</span>
          </div>
          {ordersError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              {ordersError}
            </div>
          )}
          {orders.length > 0 ? (
            <div className="order-list">
              {orders.map((order) => (
                <article className="order-card" key={order.id}>
                  <div className="order-card-heading">
                    <div>
                      <p className="eyebrow">Pedido #{order.id}</p>
                      <p className="muted-copy">
                        Retiro: {formatUtcDateTime(order.fecha_retiro)}
                      </p>
                    </div>
                    <span className={`order-status status-${order.estado}`}>
                      {orderStatusLabels[order.estado] || order.estado}
                    </span>
                  </div>
                  <ul className="order-lines">
                    {order.detalles.map((detail) => (
                      <li key={detail.id}>
                        <span>{detail.cantidad} × {productName(detail.producto)}</span>
                        <strong>{formatPrice(detail.subtotal)}</strong>
                      </li>
                    ))}
                  </ul>
                  <div className="order-card-footer">
                    <span>Creado: {formatUtcDateTime(order.creado_en)}</span>
                    <strong>Total: {formatPrice(order.total)}</strong>
                  </div>
                  {order.estado === 'pendiente' && (
                    <button
                      className="button button-secondary cancel-order-button"
                      disabled={busyOrderId === order.id}
                      onClick={() => cancelOrder(order)}
                      type="button"
                    >
                      {busyOrderId === order.id ? 'Cancelando…' : 'Cancelar pedido'}
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">Todavía no tienes pedidos registrados.</p>
          )}
        </section>
      )}
    </section>
  )
}

export { ClientWorkspace }
