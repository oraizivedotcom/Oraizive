interface MaxWContainerProps {
  children: React.ReactNode;
  className?: string;
}

export default function MaxWContainer({
  children,
  className,
}: MaxWContainerProps) {
  return (
    <div className={`max-w-[1500px] mx-auto md:px-10 px-2.5 ${className}`}>
      {children}
    </div>
  );
}
