import { useEffect, useMemo, useState } from 'react'
import api from '../api/client.js'
import {
  describeApiError,
  fetchAllPages,
  getApiError,
} from '../api/resources.js'
import { formatPrice, formatUtcDateTime } from '../utils/format.js'

const emptyProduct = {
  code: '',
  name: '',
  description: '',
  price: '',
  stock: '0',
  category: '',
  is_available: true,
}

const orderStatusLabels = {
  pendiente: 'Pendiente',
  en_preparacion: 'En preparación',
  listo: 'Listo para retirar',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
}

const nextOrderAction = {
  pendiente: 'Iniciar preparación',
  en_preparacion: 'Marcar como listo',
  listo: 'Marcar como entregado',
}

function ManagerWorkspace() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [orders, setOrders] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [productError, setProductError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [ordersError, setOrdersError] = useState('')
  const [activeTab, setActiveTab] = useState('products')
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(emptyProduct)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [busyProductId, setBusyProductId] = useState(null)
  const [busyOrderId, setBusyOrderId] = useState(null)
  const [orderActionError, setOrderActionError] = useState('')
  const [todayUtc, setTodayUtc] = useState(() => new Date().toISOString().slice(0, 10))

  useEffect(() => {
    let active = true

    async function loadWorkspace() {
      const [productsResult, categoriesResult, ordersResult] = await Promise.allSettled([
        fetchAllPages('/products/'),
        fetchAllPages('/categories/'),
        fetchAllPages('/pedidos/'),
      ])

      if (!active) {
        return
      }

      if (productsResult.status === 'fulfilled') {
        setProducts(productsResult.value)
      } else {
        setProductError(describeApiError(productsResult.reason))
      }

      if (categoriesResult.status === 'fulfilled') {
        setCategories(categoriesResult.value)
      } else {
        setCategoryError(describeApiError(categoriesResult.reason))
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

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setTodayUtc(new Date().toISOString().slice(0, 10))
    }, 60_000)
    return () => window.clearInterval(intervalId)
  }, [])

  const todaysOrders = useMemo(() => {
    return orders.filter((order) => (
      order.fecha_retiro.slice(0, 10) === todayUtc
    ))
  }, [orders, todayUtc])

  function openCreateForm() {
    setEditingProduct(null)
    setForm({ ...emptyProduct })
    setFieldErrors({})
    setFormError('')
    setIsFormOpen(true)
  }

  function openEditForm(product) {
    setEditingProduct(product)
    setForm({
      code: product.code,
      name: product.name,
      description: product.description || '',
      price: String(product.price),
      stock: String(product.stock),
      category: String(product.category),
      is_available: product.is_available,
    })
    setFieldErrors({})
    setFormError('')
    setIsFormOpen(true)
  }

  function closeForm() {
    setIsFormOpen(false)
    setEditingProduct(null)
    setFieldErrors({})
    setFormError('')
  }

  function updateForm(event) {
    const { name, value, checked, type } = event.target
    setForm((currentForm) => ({
      ...currentForm,
      [name]: type === 'checkbox' ? checked : value,
    }))
    setFieldErrors((currentErrors) => {
      if (!currentErrors[name]) {
        return currentErrors
      }
      const nextErrors = { ...currentErrors }
      delete nextErrors[name]
      return nextErrors
    })
  }

  async function saveProduct(event) {
    event.preventDefault()
    setFieldErrors({})
    setFormError('')
    setIsSaving(true)

    const payload = {
      ...form,
      category: Number(form.category),
      stock: Number(form.stock),
    }

    try {
      let savedProduct
      if (editingProduct) {
        const { data } = await api.put(`/products/${editingProduct.id}/`, payload)
        savedProduct = data
      } else {
        const { data } = await api.post('/products/', payload)
        savedProduct = data
      }
      setProducts((currentProducts) => (
        editingProduct
          ? currentProducts.map((product) => (
            product.id === editingProduct.id ? savedProduct : product
          ))
          : [...currentProducts, savedProduct]
      ))
      closeForm()
    } catch (error) {
      const apiError = getApiError(error)
      setFieldErrors(apiError.fields)
      setFormError(
        apiError.message
        || (Object.keys(apiError.fields).length
          ? ''
          : 'No fue posible guardar el producto.'),
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function deleteProduct(product) {
    if (!window.confirm(`¿Eliminar el producto "${product.name}"?`)) {
      return
    }

    setBusyProductId(product.id)
    setProductError('')
    try {
      await api.delete(`/products/${product.id}/`)
      setProducts((currentProducts) => (
        currentProducts.filter((currentProduct) => currentProduct.id !== product.id)
      ))
    } catch (error) {
      setProductError(describeApiError(error))
    } finally {
      setBusyProductId(null)
    }
  }

  async function advanceOrder(order) {
    setBusyOrderId(order.id)
    setOrderActionError('')
    try {
      const { data } = await api.post(`/pedidos/${order.id}/avanzar-estado/`)
      setOrders((currentOrders) => currentOrders.map((currentOrder) => (
        currentOrder.id === order.id ? data : currentOrder
      )))
    } catch (error) {
      setOrderActionError(describeApiError(error))
    } finally {
      setBusyOrderId(null)
    }
  }

  function productName(productId) {
    return products.find((product) => product.id === productId)?.name
      || `Producto #${productId}`
  }

  if (isLoading) {
    return <p className="workspace-loading" role="status">Cargando productos y pedidos…</p>
  }

  return (
    <section className="workspace">
      <nav className="workspace-tabs" aria-label="Secciones de encargado">
        <button
          aria-pressed={activeTab === 'products'}
          className="workspace-tab"
          onClick={() => setActiveTab('products')}
          type="button"
        >
          Productos
        </button>
        <button
          aria-pressed={activeTab === 'orders'}
          className="workspace-tab"
          onClick={() => setActiveTab('orders')}
          type="button"
        >
          Pedidos de hoy <span className="tab-count">{todaysOrders.length}</span>
        </button>
      </nav>

      {activeTab === 'products' && (
        <section className="workspace-section" aria-labelledby="products-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Administración</p>
              <h2 id="products-title">Productos</h2>
            </div>
            <button className="button button-primary" onClick={openCreateForm} type="button">
              Agregar producto
            </button>
          </div>

          {productError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              {productError}
            </div>
          )}
          {categoryError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              No se pudieron cargar las categorías: {categoryError}
            </div>
          )}

          {isFormOpen && (
            <form className="product-form" onSubmit={saveProduct}>
              <div className="section-heading form-heading">
                <h3>{editingProduct ? 'Editar producto' : 'Nuevo producto'}</h3>
                <button
                  aria-label="Cerrar formulario"
                  className="icon-button"
                  onClick={closeForm}
                  type="button"
                >
                  ×
                </button>
              </div>
              {formError && (
                <div className="workspace-notice workspace-notice-error" role="alert">
                  {formError}
                </div>
              )}
              <div className="product-form-grid">
                <label className="field-control">
                  <span>Código</span>
                  <input
                    aria-invalid={Boolean(fieldErrors.code)}
                    aria-describedby={fieldErrors.code ? 'product-code-error' : undefined}
                    maxLength="7"
                    name="code"
                    onChange={updateForm}
                    pattern="CAF-[0-9]{3}"
                    placeholder="CAF-001"
                    required
                    value={form.code}
                  />
                  {fieldErrors.code && (
                    <span className="field-error" id="product-code-error">{fieldErrors.code}</span>
                  )}
                </label>

                <label className="field-control">
                  <span>Nombre</span>
                  <input
                    aria-invalid={Boolean(fieldErrors.name)}
                    aria-describedby={fieldErrors.name ? 'product-name-error' : undefined}
                    maxLength="150"
                    name="name"
                    onChange={updateForm}
                    required
                    value={form.name}
                  />
                  {fieldErrors.name && (
                    <span className="field-error" id="product-name-error">{fieldErrors.name}</span>
                  )}
                </label>

                <label className="field-control">
                  <span>Precio (CLP)</span>
                  <input
                    aria-invalid={Boolean(fieldErrors.price)}
                    aria-describedby={fieldErrors.price ? 'product-price-error' : undefined}
                    max="20000"
                    min="100"
                    name="price"
                    onChange={updateForm}
                    required
                    step="0.01"
                    type="number"
                    value={form.price}
                  />
                  {fieldErrors.price && (
                    <span className="field-error" id="product-price-error">{fieldErrors.price}</span>
                  )}
                </label>

                <label className="field-control">
                  <span>Stock</span>
                  <input
                    aria-invalid={Boolean(fieldErrors.stock)}
                    aria-describedby={fieldErrors.stock ? 'product-stock-error' : undefined}
                    min="0"
                    name="stock"
                    onChange={updateForm}
                    required
                    step="1"
                    type="number"
                    value={form.stock}
                  />
                  {fieldErrors.stock && (
                    <span className="field-error" id="product-stock-error">{fieldErrors.stock}</span>
                  )}
                </label>

                <label className="field-control">
                  <span>Categoría</span>
                  <select
                    aria-invalid={Boolean(fieldErrors.category)}
                    aria-describedby={fieldErrors.category ? 'product-category-error' : undefined}
                    name="category"
                    onChange={updateForm}
                    required
                    value={form.category}
                  >
                    <option value="">Selecciona una categoría</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  {fieldErrors.category && (
                    <span className="field-error" id="product-category-error">
                      {fieldErrors.category}
                    </span>
                  )}
                </label>

                <label className="field-control field-control-wide">
                  <span>Descripción</span>
                  <textarea
                    aria-invalid={Boolean(fieldErrors.description)}
                    aria-describedby={fieldErrors.description ? 'product-description-error' : undefined}
                    name="description"
                    onChange={updateForm}
                    rows="3"
                    value={form.description}
                  />
                  {fieldErrors.description && (
                    <span className="field-error" id="product-description-error">
                      {fieldErrors.description}
                    </span>
                  )}
                </label>
              </div>
              <label className="checkbox-control">
                <input
                  aria-invalid={Boolean(fieldErrors.is_available)}
                  name="is_available"
                  onChange={updateForm}
                  type="checkbox"
                  checked={form.is_available}
                />
                <span>Disponible para la venta</span>
                {fieldErrors.is_available && (
                  <span className="field-error">{fieldErrors.is_available}</span>
                )}
              </label>
              <div className="form-actions">
                <button
                  className="button button-secondary"
                  onClick={closeForm}
                  type="button"
                >
                  Cancelar
                </button>
                <button className="button button-primary" disabled={isSaving} type="submit">
                  {isSaving ? 'Guardando…' : editingProduct ? 'Guardar cambios' : 'Crear producto'}
                </button>
              </div>
            </form>
          )}

          {products.length > 0 ? (
            <div className="manager-product-list">
              {products.map((product) => (
                <article className="manager-product-row" key={product.id}>
                  <div className="manager-product-main">
                    <span className="product-code">{product.code}</span>
                    <strong>{product.name}</strong>
                    <span>{categories.find((category) => category.id === product.category)?.name
                      || 'Sin categoría'}</span>
                  </div>
                  <div className="manager-product-stock">
                    <strong>{formatPrice(product.price)}</strong>
                    <span>{product.stock} en stock · {
                      product.is_available ? 'Disponible' : 'No disponible'
                    }</span>
                  </div>
                  <div className="manager-product-actions">
                    <button
                      className="button button-secondary"
                      onClick={() => openEditForm(product)}
                      type="button"
                    >
                      Editar
                    </button>
                    <button
                      className="button button-danger"
                      disabled={busyProductId === product.id}
                      onClick={() => deleteProduct(product)}
                      type="button"
                    >
                      {busyProductId === product.id ? 'Eliminando…' : 'Eliminar'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">No hay productos para mostrar.</p>
          )}
        </section>
      )}

      {activeTab === 'orders' && (
        <section className="workspace-section" aria-labelledby="today-orders-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Control de pedidos</p>
              <h2 id="today-orders-title">Pedidos de hoy</h2>
            </div>
            <span className="muted-copy">{todayUtc} · UTC</span>
          </div>
          {ordersError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              {ordersError}
            </div>
          )}
          {orderActionError && (
            <div className="workspace-notice workspace-notice-error" role="alert">
              {orderActionError}
            </div>
          )}
          {todaysOrders.length > 0 ? (
            <div className="order-list">
              {todaysOrders.map((order) => (
                <article className="order-card manager-order-card" key={order.id}>
                  <div className="order-card-heading">
                    <div>
                      <p className="eyebrow">Pedido #{order.id} · Cliente #{order.cliente}</p>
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
                  {nextOrderAction[order.estado] && (
                    <button
                      className="button button-primary advance-order-button"
                      disabled={busyOrderId === order.id}
                      onClick={() => advanceOrder(order)}
                      type="button"
                    >
                      {busyOrderId === order.id
                        ? 'Actualizando…'
                        : nextOrderAction[order.estado]}
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="empty-state">No hay pedidos programados para hoy (UTC).</p>
          )}
        </section>
      )}
    </section>
  )
}

export { ManagerWorkspace }
