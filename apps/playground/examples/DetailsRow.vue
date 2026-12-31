<script setup lang="ts">
import { ref } from 'vue'

import { type Column, QueryTable, type TableQuery } from '@dolusoft/query-table'

// Log sources, two lines each. The `details-<field>` slots draw the second
// line under the columns they belong to; `spanDetails` lets the status cover
// both. `row-attributes` writes the record's key and marks the one that is
// open in the side panel: attributes of the page, read by its CSS and tests.
interface Source {
  id: string
  name: string
  address: string
  vendor: string
  received: string
  events: number
  status: string
}

const sources: Source[] = [
  {
    id: 'fw-edge',
    name: 'Edge firewall',
    address: '10.0.0.1',
    vendor: 'FortiGate 100F',
    received: '12 seconds ago',
    events: 48210,
    status: 'Active'
  },
  {
    id: 'dc-01',
    name: 'Domain controller',
    address: '10.0.0.12',
    vendor: 'Windows Server 2022',
    received: '1 minute ago',
    events: 9120,
    status: 'Active'
  },
  {
    id: 'vpn-gw',
    name: 'VPN gateway',
    address: '10.0.0.40',
    vendor: 'pfSense',
    received: '3 hours ago',
    events: 0,
    status: 'Silent'
  }
]

const columns: Column[] = [
  { field: 'name', title: 'Source' },
  { field: 'events', title: 'Events today', type: 'integer' },
  { field: 'status', title: 'Status', spanDetails: true }
]
const query = ref<TableQuery>({
  page: 1,
  pageSize: 10,
  sort: null,
  filters: []
})

const open = ref('dc-01')
const rowAttributes = (row: Source) => ({
  'data-row-key': row.id,
  'data-open': row.id === open.value ? '' : undefined
})
</script>

<template>
  <div
    class="[&_tr[data-open]>td:first-child]:shadow-[inset_3px_0_var(--primary)]"
  >
    <QueryTable
      v-model:query="query"
      :columns="columns"
      :rows="sources"
      :total-rows="sources.length"
      row-key="id"
      :row-attributes="rowAttributes"
    >
      <template #cell-name="{ row }">
        <button
          type="button"
          class="font-medium hover:underline"
          @click="open = (row as Source).id"
        >
          {{ (row as Source).name }}
        </button>
      </template>
      <template #details-name="{ row }">
        {{ (row as Source).address }}, {{ (row as Source).vendor }}
      </template>
      <template #details-events="{ row }">
        Last one {{ (row as Source).received }}
      </template>
    </QueryTable>
  </div>
</template>
