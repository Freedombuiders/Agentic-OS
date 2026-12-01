// Isolated, side-effect-free fixture: no app/API imports and no application writes.
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { Button } from './button';
import { Input } from './input';
import { Textarea } from './textarea';
import { Label } from './label';
import { NativeSelect, NativeSelectOption } from './native-select';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from './card';
import { Badge } from './badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogClose } from './dialog';
import { Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription } from './sheet';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from './select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from './tabs';
import { Switch } from './switch';
import { Checkbox } from './checkbox';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from './tooltip';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './dropdown-menu';
import { Popover, PopoverTrigger, PopoverContent } from './popover';
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandItem } from './command';
import { Separator } from './separator';
import { ScrollArea } from './scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';
import { Alert, AlertTitle, AlertDescription } from './alert';
import { Skeleton } from './skeleton';
import { Modal } from '../Modal';
import { ConfirmModal } from '../ConfirmModal';
import '../../styles/main.css';

function FoundationFixture() {
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [command, setCommand] = useState(false);
  const [selected, setSelected] = useState('alpha');
  const [checked, setChecked] = useState(false);
  const [output, setOutput] = useState('');
  return <TooltipProvider><main className="h-dvh overflow-y-auto p-6"><div className="mx-auto max-w-4xl space-y-6">
    <h1 className="text-[28px] font-semibold tracking-tight">Shared UI compatibility</h1>
    <div className="flex flex-wrap gap-2"><Button onClick={() => document.documentElement.setAttribute('data-appearance', 'light')}>Light theme</Button><Button variant="secondary" onClick={() => document.documentElement.setAttribute('data-appearance', 'dark')}>Dark theme</Button><Badge>Registry source</Badge></div>
    <Card><CardHeader><CardTitle>Form controls</CardTitle><CardDescription>Local fixture only</CardDescription></CardHeader><CardContent className="space-y-4">
      <Label htmlFor="fixture-name">Name</Label><Input id="fixture-name" placeholder="Name" class="legacy-class" className="new-class"/>
      <Label htmlFor="fixture-notes">Notes</Label><Textarea id="fixture-notes" placeholder="Notes"/>
      <NativeSelect aria-label="Native choice"><NativeSelectOption value="one">One</NativeSelectOption><NativeSelectOption value="two">Two</NativeSelectOption></NativeSelect>
      <Select value={selected} onValueChange={setSelected}><SelectTrigger aria-label="Radix choice"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="alpha">Alpha</SelectItem><SelectItem value="beta">Beta</SelectItem><SelectItem value="gamma" disabled>Gamma</SelectItem></SelectContent></Select>
      <div className="flex items-center gap-4"><Switch aria-label="Notifications" checked={checked} onCheckedChange={setChecked}/><Checkbox aria-label="Accept"/><Button disabled>Disabled</Button><Button loading>Loading</Button></div>
    </CardContent></Card>
    <div className="flex flex-wrap gap-3">
      <Dialog open={dialog} onOpenChange={setDialog}><DialogTrigger asChild><Button>Open dialog</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Focus dialog</DialogTitle><DialogDescription>Verify portal, loop, Escape and return focus.</DialogDescription></DialogHeader><Input aria-label="Dialog input"/><DialogClose asChild><Button>Done</Button></DialogClose></DialogContent></Dialog>
      <Sheet open={sheet} onOpenChange={setSheet}><SheetTrigger asChild><Button variant="outline">Open sheet</Button></SheetTrigger><SheetContent><SheetHeader><SheetTitle>Focus sheet</SheetTitle><SheetDescription>Controlled side panel</SheetDescription></SheetHeader><Input aria-label="Sheet input"/></SheetContent></Sheet>
      <Button onClick={() => setLegacy(true)}>Open legacy modal</Button><Modal open={legacy} onClose={() => setLegacy(false)} title="Legacy modal"><Input aria-label="Legacy input"/><Button>Last legacy action</Button></Modal>
      <Button variant="destructive" onClick={() => setConfirm(true)}>Open confirmation</Button><ConfirmModal open={confirm} onClose={() => setConfirm(false)} onConfirm={() => setBusy(true)} title="Confirm local action" body="No external action is performed." loading={busy}/>
      <Button onClick={() => setCommand(true)}>Open commands</Button><CommandDialog open={command} onOpenChange={setCommand}><CommandInput placeholder="Find command"/><CommandList><CommandEmpty>No matches</CommandEmpty><CommandItem onSelect={() => {setOutput('Selected Alpha');setCommand(false);}}>Alpha command</CommandItem><CommandItem onSelect={() => {setOutput('Selected Beta');setCommand(false);}}>Beta command</CommandItem></CommandList></CommandDialog>
      <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Open menu</Button></DropdownMenuTrigger><DropdownMenuContent><DropdownMenuItem onSelect={() => setOutput('Menu selected')}>Menu action</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      <Popover><PopoverTrigger asChild><Button variant="outline">Open popover</Button></PopoverTrigger><PopoverContent><Input aria-label="Popover input"/></PopoverContent></Popover>
      <Tooltip><TooltipTrigger asChild><Button variant="ghost">Tooltip target</Button></TooltipTrigger><TooltipContent>Helpful tooltip</TooltipContent></Tooltip>
    </div>
    <output aria-label="Fixture output">{output}</output><Separator/>
    <Tabs defaultValue="overview"><TabsList aria-label="Example tabs"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="details">Details</TabsTrigger></TabsList><TabsContent value="overview">Overview panel</TabsContent><TabsContent value="details">Details panel</TabsContent></Tabs>
    <ScrollArea className="h-32 rounded-lg border"><Table><TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{Array.from({length:8}, (_, i) => <TableRow key={i}><TableCell>Record {i+1}</TableCell><TableCell><Badge variant="secondary">Ready</Badge></TableCell></TableRow>)}</TableBody></Table></ScrollArea>
    <Alert><AlertTitle>Safe verification</AlertTitle><AlertDescription>All interactions stay within local component state.</AlertDescription></Alert><Skeleton className="h-8 w-full"/>
  </div></main></TooltipProvider>;
}
render(<FoundationFixture/>, document.getElementById('app')!);
