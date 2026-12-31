<script setup lang="ts">
import { RouterIcon, ServerIcon, WifiIcon } from '@lucide/vue'
import { ref, type Component } from 'vue'

import { Label } from '@/ui/label'
import { NativeSelect, NativeSelectOption } from '@/ui/native-select'
import type { Column } from '@dolusoft/query-table'
import { CellStack } from '@dolusoft/query-table/cells'
import { DataTable } from '@dolusoft/query-table/data-table'

import photo from './media/photo.png'
import squareLogo from './media/square-logo.svg'
import wideLogo from './media/wide-logo.svg'

// A logo, a picture or an icon at the start of a row, drawn in the
// `cell-<field>` slot of the first column next to a `CellStack`. The table
// takes no size: the box is this page's own markup, and one CSS variable,
// `--media-size`, sets it for every row. The same slot draws the table and,
// with `:header="false"`, the list.

/** What a row shows at its start. `kind` decides which field it has. */
type Media =
  /** The address of a picture: PNG, JPG, WebP or an SVG file. */
  | { kind: 'image'; src: string }
  /** A component that draws an `svg`: an icon of a set or one of your own. */
  | { kind: 'icon'; icon: Component }

interface Device {
  id: number
  name: string
  note: string
  site: string
  /** `null` draws the default icon in a box of the same size. */
  media: Media | null
}

// A plain array: in a deep `ref` the icon components would become reactive.
// Rows from a server belong in a `shallowRef`.
const devices: Device[] = [
  {
    id: 1,
    name: 'Main office firewall',
    note: 'A square SVG logo',
    site: 'Istanbul',
    media: { kind: 'image', src: squareLogo }
  },
  {
    id: 2,
    name: 'Branch gateway',
    note: 'A wide SVG logo keeps its proportions',
    site: 'Ankara',
    media: { kind: 'image', src: wideLogo }
  },
  {
    id: 3,
    name: 'Lobby camera',
    note: 'A PNG picture',
    site: 'Izmir',
    media: { kind: 'image', src: photo }
  },
  {
    id: 4,
    name: 'Guest access point',
    note: 'An icon component',
    site: 'Istanbul',
    media: { kind: 'icon', icon: WifiIcon }
  },
  {
    id: 5,
    name: 'Core router',
    note: 'Another icon component',
    site: 'Ankara',
    media: { kind: 'icon', icon: RouterIcon }
  },
  {
    id: 6,
    name: 'Unknown device',
    note: 'No media: the default icon',
    site: 'Izmir',
    media: null
  }
]

const columns: Column[] = [
  { field: 'id', type: 'integer', hide: true },
  { field: 'name', title: 'Device' },
  { field: 'site', title: 'Site', width: '8rem' }
]

const views = { table: 'Table', list: 'List without a header' } as const
const view = ref<keyof typeof views>('table')

const sizes = [24, 32, 40, 56] as const
const size = ref<(typeof sizes)[number]>(40)

const shapes = {
  rounded: { label: 'Rounded', class: 'rounded-md' },
  circle: { label: 'Circle', class: 'rounded-full' }
} as const
const shape = ref<keyof typeof shapes>('rounded')
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap gap-4">
      <div class="flex flex-col gap-1">
        <Label for="media-view">View</Label>
        <NativeSelect id="media-view" v-model="view" size="sm">
          <NativeSelectOption
            v-for="(label, value) in views"
            :key="value"
            :value="value"
            >{{ label }}</NativeSelectOption
          >
        </NativeSelect>
      </div>
      <div class="flex flex-col gap-1">
        <Label for="media-size">Size</Label>
        <NativeSelect id="media-size" v-model="size" size="sm">
          <NativeSelectOption v-for="value in sizes" :key="value" :value="value"
            >{{ value }} × {{ value }}</NativeSelectOption
          >
        </NativeSelect>
      </div>
      <div class="flex flex-col gap-1">
        <Label for="media-shape">Shape</Label>
        <NativeSelect id="media-shape" v-model="shape" size="sm">
          <NativeSelectOption
            v-for="(option, value) in shapes"
            :key="value"
            :value="value"
            >{{ option.label }}</NativeSelectOption
          >
        </NativeSelect>
      </div>
    </div>
    <div :style="{ '--media-size': `${size}px` }">
      <DataTable
        :columns="columns"
        :rows="devices"
        row-key="id"
        :header="view === 'table'"
        :sortable="view === 'table'"
        aria-label="Devices"
      >
        <template #cell-name="{ row }">
          <div class="flex items-center gap-3">
            <!-- The name is next to it, so the media is decoration. -->
            <span
              class="row-media grid size-(--media-size) shrink-0 place-items-center overflow-hidden bg-muted text-muted-foreground"
              :class="shapes[shape].class"
              aria-hidden="true"
            >
              <img
                v-if="row.media?.kind === 'image'"
                :src="row.media.src"
                alt=""
                class="size-full object-contain"
              />
              <component
                :is="row.media?.icon ?? ServerIcon"
                v-else
                class="size-1/2"
              />
            </span>
            <CellStack :primary="row.name" :secondary="row.note" />
          </div>
        </template>
      </DataTable>
    </div>
  </div>
</template>
