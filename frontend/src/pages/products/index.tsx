import { Fragment, useMemo, useState } from 'react'

import { ProductForm } from '../../components/production/ProductForm'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Feedback } from '../../components/ui/Feedback'
import { IconActionButton } from '../../components/ui/IconActionButton'
import { EditIcon, EyeIcon, PlusIcon, TrashIcon } from '../../components/ui/icons'
import { Modal } from '../../components/ui/Modal'
import { PartsTable } from '../../components/ui/PartsTable'
import { RowMenu } from '../../components/ui/RowMenu'
import { SearchField } from '../../components/ui/SearchField'
import { Table } from '../../components/ui/Table'
import { useAddressShortcut } from '../../hooks/useAddressShortcut'
import { useFeedback } from '../../hooks/useFeedback'
import { usePageSummary } from '../../hooks/usePageSummary'
import { useProductMutations } from '../../hooks/useProductMutations'
import { useProducts } from '../../hooks/useProducts'
import { getHttpErrorMessage } from '../../lib/httpClient'
import { formatCurrency } from '../../lib/money'
import { countLabel, matchesSearch } from '../../lib/text'
import type { CreateProductInput, Product } from '../../types/product'

const columns = [
  { label: 'Produto' },
  { label: 'Peças', align: 'right' as const },
  { label: 'Preço', align: 'right' as const },
  { label: 'Ações' },
]

export const Products = () => {
  const openNew = useAddressShortcut('new') === '1'
  const { data: products, isLoading, error } = useProducts()
  const { create, update, remove } = useProductMutations()
  const { feedback, showMessage } = useFeedback()
  const [search, setSearch] = useState('')
  const [isCreateOpen, setIsCreateOpen] = useState(openNew)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  usePageSummary(products && !error ? countLabel(products.length, 'produto', 'produtos') : null)

  const displayedProducts = (products ?? []).filter((product) => matchesSearch(search, product.name))

  // memorizado: um objeto novo a cada renderização reiniciaria o formulário
  const editDefaultValues = useMemo<CreateProductInput | undefined>(() => {
    if (!editingProduct) return undefined

    return {
      name: editingProduct.name,
      description: editingProduct.description ?? '',
      defaultSalePrice: editingProduct.defaultSalePrice,
      isActive: editingProduct.isActive,
      parts: editingProduct.parts,
    }
  }, [editingProduct])

  const openCreate = () => {
    setFormError(null)
    setIsCreateOpen(true)
  }

  const openEdit = (product: Product) => {
    setFormError(null)
    setEditingProduct(product)
  }

  const closeForm = () => {
    setFormError(null)
    setIsCreateOpen(false)
    setEditingProduct(null)
  }

  const handleSubmit = async (values: CreateProductInput) => {
    setFormError(null)
    try {
      if (editingProduct) await update.mutateAsync({ id: editingProduct.id, payload: values })
      else await create.mutateAsync(values)
      showMessage(editingProduct ? 'Produto atualizado com sucesso!' : 'Produto criado com sucesso!')
      closeForm()
      return true
    } catch (err) {
      const message = getHttpErrorMessage(err, editingProduct ? 'Erro ao atualizar produto.' : 'Erro ao criar produto.')
      setFormError(message)
      showMessage(message, 'error')
      return false
    }
  }

  const handleDelete = (product: Product) => {
    if (!window.confirm(`Remover o produto "${product.name}"?`)) return
    remove.mutate(product.id, {
      onSuccess: () => showMessage('Produto removido!'),
      onError: (err) => showMessage(getHttpErrorMessage(err, 'Erro ao remover produto.'), 'error'),
    })
  }

  const message = isLoading ? (
    'Carregando produtos...'
  ) : error ? (
    <span className="text-red-700">Não foi possível carregar os produtos.</span>
  ) : !products?.length ? (
    <EmptyState title="Nenhum produto cadastrado ainda." text="Com o catálogo, o pedido já vem com o preço e o plano do dia calcula as peças." />
  ) : displayedProducts.length === 0 ? (
    `Nenhum produto encontrado para "${search.trim()}".`
  ) : null

  return (
    <section className="mx-auto max-w-6xl space-y-5">
      <div className="flex items-center justify-between gap-4">
        <SearchField label="Buscar produto" value={search} onChange={setSearch} />
        <Button onClick={openCreate}>
          <PlusIcon />
          Novo produto
        </Button>
      </div>

      <Feedback message={feedback} />

      <Table columns={columns} message={message} minWidth="min-w-[560px]">
        {displayedProducts.map((product) => {
          const expanded = expandedId === product.id
          const toggleParts = () => setExpandedId(expanded ? null : product.id)

          return (
            <Fragment key={product.id}>
              <tr>
                <td className="px-5 py-3">
                  <p className="font-semibold">
                    {product.name}
                    {!product.isActive && (
                      <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">Inativo</span>
                    )}
                  </p>
                  {product.description && <p className="text-brand-800">{product.description}</p>}
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-label={expanded ? 'Ocultar peças' : 'Ver peças'}
                    title={expanded ? 'Ocultar peças' : 'Ver peças'}
                    className="rounded-lg px-2 py-1 font-semibold text-brand-700 underline hover:bg-brand-50"
                    onClick={toggleParts}
                  >
                    {product.parts.length}
                  </button>
                </td>
                <td className="whitespace-nowrap px-5 py-3 text-right">{formatCurrency(product.defaultSalePrice)}</td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-1">
                    <IconActionButton label="Editar produto" onClick={() => openEdit(product)}>
                      <EditIcon />
                    </IconActionButton>
                    <RowMenu
                      items={[
                        { label: expanded ? 'Ocultar peças' : 'Ver peças', icon: <EyeIcon />, onSelect: toggleParts },
                        {
                          label: 'Remover produto',
                          icon: <TrashIcon />,
                          danger: true,
                          disabled: remove.isPending,
                          onSelect: () => handleDelete(product),
                        },
                      ]}
                    />
                  </div>
                </td>
              </tr>
              {expanded && (
                <tr>
                  <td colSpan={columns.length} className="bg-brand-50/60 px-5 py-3">
                    <PartsTable parts={product.parts} />
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </Table>

      {(isCreateOpen || editingProduct) && (
        <Modal title={editingProduct ? editingProduct.name : 'Novo produto'} error={formError} onClose={closeForm}>
          <ProductForm
            defaultValues={editDefaultValues}
            onSubmit={handleSubmit}
            isSubmitting={create.isPending || update.isPending}
          />
        </Modal>
      )}
    </section>
  )
}
