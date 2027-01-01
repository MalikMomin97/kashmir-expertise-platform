import { Boxes } from "./boxes";
import { PERMISSIONS } from "@/lib/core/staff";
export const PermissionBoxes = ({ on = [] }: { on?: string[] }) => <Boxes legend="What they can do" name="permission" options={Object.entries(PERMISSIONS)} on={on} />;
