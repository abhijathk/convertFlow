<script lang="ts">
  import upload from '../../ConvertFlow-UI-Kit/icons/upload.svg?url';
  import download from '../../ConvertFlow-UI-Kit/icons/download.svg?url';
  import copy from '../../ConvertFlow-UI-Kit/icons/copy.svg?url';
  import table from '../../ConvertFlow-UI-Kit/icons/table.svg?url';
  import documentIcon from '../../ConvertFlow-UI-Kit/icons/document.svg?url';
  import folder from '../../ConvertFlow-UI-Kit/icons/folder.svg?url';
  import layers from '../../ConvertFlow-UI-Kit/icons/layers.svg?url';
  import eye from '../../ConvertFlow-UI-Kit/icons/eye.svg?url';
  import plus from '../../ConvertFlow-UI-Kit/icons/plus.svg?url';
  import undo from '../../ConvertFlow-UI-Kit/icons/undo.svg?url';
  import redo from '../../ConvertFlow-UI-Kit/icons/redo.svg?url';
  import save from '../../ConvertFlow-UI-Kit/icons/save.svg?url';
  import arrow from '../../ConvertFlow-UI-Kit/icons/arrow-right.svg?url';
  import sparkles from '../../ConvertFlow-UI-Kit/icons/sparkles.svg?url';
  import cloud from '../../ConvertFlow-UI-Kit/icons/cloud.svg?url';
  import grid from '../../ConvertFlow-UI-Kit/icons/grid.svg?url';
  import pen from '../../ConvertFlow-UI-Kit/icons/pen.svg?url';
  const icons = { upload, download, copy, table, document: documentIcon, folder, layers, eye,
    plus, undo, redo, save, arrow, sparkles, cloud, grid, pen };
  let {name, large = false}: {name: keyof typeof icons; large?: boolean} = $props();
</script>

<span aria-hidden="true" class="data-icon" class:large style:--icon={`url("${icons[name]}")`}></span>

<style>
  .data-icon {
    display: inline-grid;
    place-items: center;
    flex: none;
    vertical-align: middle;
    --size: 16px;
  }
  .data-icon::before {
    content: '';
    width: var(--size);
    height: var(--size);
    background: currentColor;
    mask: var(--icon) center / contain no-repeat;
  }
  .large {
    --size: 26px;
    width: 50px;
    height: 50px;
    background: var(--cf-primary-container);
    color: var(--cf-on-primary-container);
    border-radius: 16px;
    margin: 0 auto 4px;
  }
</style>
