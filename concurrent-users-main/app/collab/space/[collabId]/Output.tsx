export default function OutputTerminal({ output }: { output: string }) {
	return (
		<div>
			<h1 className=" text-lg">Output</h1>
			<pre
				style={{ height: "15vw" }}
				className=" min-h-32 overflow-auto whitespace-pre-wrap break-words bg-gray-700 p-2 font-mono text-sm"
			>
				{output}
			</pre>
		</div>
	);
}
