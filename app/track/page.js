import Tracker from "./tracker";

export default async function Page({ searchParams }) {
  const { id } = await searchParams;
  return <Tracker initialId={typeof id === "string" ? id : ""} />;
}
